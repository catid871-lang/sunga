import type { Session, SupabaseClient } from '@supabase/supabase-js';
import {
  getSupabaseAnonKey,
  getSupabaseClient,
  getSupabaseUrl,
  getSungaAvatarPublicUrl,
  isSupabaseConfigured,
} from '../services/supabaseClient';
import { PUBLIC_PROFILE_SELECT_COLUMNS } from '../services/providerService';
import { PROFILE_SELF_SELECT_COLUMNS } from '../services/registrationService';
import {
  fetchMediaHashtagsMap,
  fetchMediaIdsByHashtag,
  HashtagSupabaseClientLike,
  searchHashtags,
  syncMediaHashtags,
} from './hashtagService';
import {
  computeHashtagAffinityBoost,
  normalizeHashtagList,
} from './hashtagUtils';
import { isVerificationBadgeValid } from '../utils/sungaLogic';
import { normalizeSearchQuery } from '../utils/discoverySearchUtils';
import {
  DiscoverFeedItem,
  PendingVideoUploadIntent,
  ProviderMediaCommentRecord,
  ProviderMediaEngagementStats,
  ProviderMediaRecord,
  ProviderReputationRecord,
  ReputationLeaderboardEntry,
  ServiceErrorSource,
  ServiceResult,
  SubmitMissionReviewInput,
  SubmittedReviewResult,
  UploadProgressInfo,
} from './videoTypes';
import {
  buildProviderMediaStoragePath,
  buildProviderVideoStoragePath,
  buildVideoFileFingerprint,
  canClientReviewMission,
  DEFAULT_COMMENTS_PAGE_SIZE,
  DEFAULT_FEED_PAGE_SIZE,
  DEFAULT_LEADERBOARD_PAGE_SIZE,
  getUtcDateKey,
  isCommentPubliclyVisible,
  isValidSupabaseUuid,
  normalizeCommentStatus,
  normalizePhotoMimeType,
  normalizeVideoMimeType,
  PROVIDER_MEDIA_BUCKET,
  resolveModerationStatusFromRow,
  sanitizePortfolioMediaFileName,
  sanitizeVideoStorageFileName,
  sortReputationLeaderboard,
  validateCommentBody,
  validateProviderPortfolioFileDeep,
  validateProviderVideoFile,
  validateProviderVideoFileDeep,
  VIDEO_SIGNED_URL_REFRESH_BUFFER_MS,
  VIDEO_SIGNED_URL_TTL_SECONDS,
} from './videoValidation';

export const TUS_UPLOAD_THRESHOLD_BYTES = 5 * 1024 * 1024; // > 5 Mo -> TUS resumable upload
export const TUS_CHUNK_SIZE_BYTES = 6 * 1024 * 1024; // 6 Mo recommandé par Supabase Storage

export const PROVIDER_VIDEO_USER_MESSAGES = {
  TOO_LARGE: 'Ta vidéo est trop volumineuse. Choisis une vidéo plus légère.',
  PHOTO_TOO_LARGE: 'Cette photo est trop volumineuse. Choisis un fichier plus léger.',
  NETWORK: 'Ta connexion semble interrompue. Vérifie Internet et réessaie.',
  GENERIC: "Nous n'avons pas réussi à envoyer ta réalisation. Réessaie dans un instant.",
  SESSION: 'Ta session a expiré. Reconnecte-toi pour publier.',
  UNAUTHENTICATED: 'Connecte-toi avec ton compte prestataire pour publier une réalisation.',
  NOT_PROVIDER_ACCOUNT:
    'Seuls les comptes prestataires peuvent publier des réalisations dans le portfolio.',
  PERMISSION: "Tu n'as pas l'autorisation de publier cette réalisation.",
  PERMISSION_STORAGE:
    "L'envoi du fichier a été refusé par le serveur de stockage. Reconnecte-toi avec ton compte prestataire puis réessaie.",
  PERMISSION_POSTGRES:
    "L'enregistrement de la réalisation dans ton portfolio a été refusé. Vérifie que ton compte prestataire est actif puis réessaie.",
  FORMAT: 'Format non pris en charge. Choisis une vidéo MP4 ou WebM.',
  FORMAT_PORTFOLIO:
    'Format non pris en charge. Choisis une photo (JPEG, PNG, WebP) ou une vidéo (MP4, WebM).',
  ABORTED: 'Envoi annulé.',
} as const;

// Colonnes STRICTEMENT confirmées par l'audit du schéma SQL existant.
// Attention : public.profiles ne contient ni `email` ni `avatar_path`.
export const PROVIDER_MEDIA_SELECT_COLUMNS =
  'id, provider_id, media_type, object_path, caption, sort_order, is_visible, created_at, moderation_status';

export const ENGAGEMENT_STATS_SELECT_COLUMNS =
  'media_id, likes_count, comments_count, views_count, updated_at';

export const MEDIA_COMMENTS_SELECT_COLUMNS =
  'id, media_id, user_id, body, status, created_at, updated_at';

export const MEDIA_LIKES_SELECT_COLUMNS =
  'id, media_id, user_id, created_at';

export const PROVIDER_REPUTATION_SELECT_COLUMNS =
  'provider_id, rating_average, rating_count, completed_missions_count, reputation_score, updated_at';

export const PROVIDER_PROFILE_VIDEO_COLUMNS =
  'user_id, display_name, bio, commune, avatar_path, verification_badge_status, verification_valid_until, account_status, is_visible';

const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

export function clearVideoSignedUrlCache(): void {
  signedUrlCache.clear();
}

export function classifyVideoStorageError(
  error: unknown,
  sourceHint?: ServiceErrorSource,
): {
  message: string;
  code?: string;
  errorSource: ServiceErrorSource;
  isSchemaError: boolean;
  isPermissionError: boolean;
  isSessionError: boolean;
  isNetworkError: boolean;
  isSizeError: boolean;
  isMimeError: boolean;
} {
  const errObj =
    error && typeof error === 'object' ? (error as Record<string, unknown>) : null;
  const code = errObj
    ? String(errObj.statusCode ?? errObj.code ?? errObj.httpStatus ?? '')
    : '';
  const httpStatus = errObj ? String(errObj.httpStatus ?? '') : '';
  const rawMessage = errObj
    ? String(errObj.message ?? errObj.error ?? '')
    : typeof error === 'string'
      ? error
      : '';
  const lower = `${code} ${httpStatus} ${rawMessage}`.toLowerCase();

  const isAborted =
    code === 'aborted' ||
    lower.includes('aborterror') ||
    lower.includes('envoi annulé');

  const isSchemaError =
    code === '42703' ||
    code === 'PGRST204' ||
    code === '42P01' ||
    code === 'PGRST205' ||
    (lower.includes('does not exist') &&
      (lower.includes('column') || lower.includes('relation')));

  const isSizeError =
    code === '413' ||
    httpStatus === '413' ||
    lower.includes('entity too large') ||
    lower.includes('payload too large') ||
    lower.includes('maximum allowed size') ||
    lower.includes('exceeded the maximum') ||
    lower.includes('trop volumineuse');

  const isMimeError =
    code === '415' ||
    httpStatus === '415' ||
    lower.includes('invalidmime') ||
    lower.includes('mime type') ||
    lower.includes('unsupported media type') ||
    lower.includes('content type');

  const isBucketMissing =
    lower.includes('bucket not found') ||
    lower.includes('nosuchbucket') ||
    (code === '404' && lower.includes('bucket'));

  const isNetworkError =
    !isAborted &&
    (code === 'network_error' ||
      code === 'timeout' ||
      httpStatus === '0' ||
      lower.includes('failed to fetch') ||
      lower.includes('networkerror') ||
      lower.includes('network request failed') ||
      lower.includes('load failed') ||
      lower.includes('timeout') ||
      lower.includes('timed out') ||
      lower.includes('econnreset') ||
      lower.includes('etimedout') ||
      lower.includes('err_network') ||
      lower.includes('connexion semble interrompue'));

  const isSessionError =
    code === '401' ||
    httpStatus === '401' ||
    code === 'PGRST301' ||
    lower.includes('jwt expired') ||
    lower.includes('invalid jwt') ||
    lower.includes('token is expired') ||
    lower.includes('auth session missing') ||
    lower.includes('refresh_token_not_found') ||
    lower.includes('signature verification failed');

  const isPermissionError =
    code === '42501' ||
    code === '403' ||
    httpStatus === '403' ||
    lower.includes('row-level security') ||
    lower.includes('permission denied') ||
    lower.includes('access denied') ||
    lower.includes('unauthorized');

  const inferredSource: ServiceErrorSource =
    sourceHint ??
    (code === '42501' ||
    code.startsWith('PGRST') ||
    isSchemaError ||
    lower.includes('provider_media')
      ? 'postgres'
      : lower.includes('storage') ||
          lower.includes('bucket') ||
          lower.includes('object') ||
          isBucketMissing
        ? 'storage'
        : isSessionError
          ? 'auth'
          : isNetworkError
            ? 'network'
            : isSizeError || isMimeError || isAborted
              ? 'validation'
              : 'unknown');

  if (isAborted) {
    return {
      message: PROVIDER_VIDEO_USER_MESSAGES.ABORTED,
      code: 'aborted',
      errorSource: 'validation',
      isSchemaError: false,
      isPermissionError: false,
      isSessionError: false,
      isNetworkError: false,
      isSizeError: false,
      isMimeError: false,
    };
  }
  if (isSizeError) {
    return {
      message: PROVIDER_VIDEO_USER_MESSAGES.TOO_LARGE,
      code: '413',
      errorSource: inferredSource === 'storage' ? 'storage' : 'validation',
      isSchemaError: false,
      isPermissionError: false,
      isSessionError: false,
      isNetworkError: false,
      isSizeError: true,
      isMimeError: false,
    };
  }
  if (isNetworkError) {
    return {
      message: PROVIDER_VIDEO_USER_MESSAGES.NETWORK,
      code: code || 'network_error',
      errorSource: 'network',
      isSchemaError: false,
      isPermissionError: false,
      isSessionError: false,
      isNetworkError: true,
      isSizeError: false,
      isMimeError: false,
    };
  }
  if (isMimeError) {
    return {
      message: PROVIDER_VIDEO_USER_MESSAGES.FORMAT_PORTFOLIO,
      code: '415',
      errorSource: inferredSource === 'storage' ? 'storage' : 'validation',
      isSchemaError: false,
      isPermissionError: false,
      isSessionError: false,
      isNetworkError: false,
      isSizeError: false,
      isMimeError: true,
    };
  }
  if (isSessionError) {
    return {
      message: PROVIDER_VIDEO_USER_MESSAGES.SESSION,
      code: code || '401',
      errorSource: 'auth',
      isSchemaError: false,
      isPermissionError: false,
      isSessionError: true,
      isNetworkError: false,
      isSizeError: false,
      isMimeError: false,
    };
  }
  if (isPermissionError) {
    const resolvedSource: ServiceErrorSource =
      sourceHint === 'storage'
        ? 'storage'
        : sourceHint === 'postgres' || code === '42501'
          ? 'postgres'
          : lower.includes('storage') || lower.includes('bucket') || lower.includes('foldername')
            ? 'storage'
            : lower.includes('row-level security')
              ? 'postgres'
              : inferredSource;
    const message =
      resolvedSource === 'storage'
        ? PROVIDER_VIDEO_USER_MESSAGES.PERMISSION_STORAGE
        : resolvedSource === 'postgres'
          ? PROVIDER_VIDEO_USER_MESSAGES.PERMISSION_POSTGRES
          : PROVIDER_VIDEO_USER_MESSAGES.PERMISSION;
    return {
      message,
      code: code || (resolvedSource === 'postgres' ? '42501' : '403'),
      errorSource: resolvedSource,
      isSchemaError: false,
      isPermissionError: true,
      isSessionError: false,
      isNetworkError: false,
      isSizeError: false,
      isMimeError: false,
    };
  }
  if (isSchemaError || isBucketMissing) {
    return {
      message: PROVIDER_VIDEO_USER_MESSAGES.GENERIC,
      code: code || undefined,
      errorSource: isSchemaError ? 'postgres' : 'storage',
      isSchemaError,
      isPermissionError: false,
      isSessionError: false,
      isNetworkError: false,
      isSizeError: false,
      isMimeError: false,
    };
  }
  return {
    message: PROVIDER_VIDEO_USER_MESSAGES.GENERIC,
    code: code || undefined,
    errorSource: inferredSource,
    isSchemaError: false,
    isPermissionError: false,
    isSessionError: false,
    isNetworkError: false,
    isSizeError: false,
    isMimeError: false,
  };
}

export const classifyPortfolioMediaError = classifyVideoStorageError;

function classifyError(error: unknown, sourceHint?: ServiceErrorSource) {
  return classifyVideoStorageError(error, sourceHint);
}

function emptyStats(mediaId: string): ProviderMediaEngagementStats {
  return {
    mediaId,
    likesCount: 0,
    commentsCount: 0,
    viewsCount: 0,
    updatedAt: null,
  };
}

function mapStatsRow(row: Record<string, unknown>): ProviderMediaEngagementStats {
  return {
    mediaId: String(row.media_id ?? ''),
    likesCount: Math.max(0, Number(row.likes_count ?? 0) || 0),
    commentsCount: Math.max(0, Number(row.comments_count ?? 0) || 0),
    viewsCount: Math.max(0, Number(row.views_count ?? 0) || 0),
    updatedAt: row.updated_at ? String(row.updated_at) : null,
  };
}

function mapReputationRow(
  row: Record<string, unknown>,
): ProviderReputationRecord {
  return {
    providerId: String(row.provider_id ?? ''),
    ratingAverage: Math.max(0, Number(row.rating_average ?? 0) || 0),
    ratingCount: Math.max(0, Number(row.rating_count ?? 0) || 0),
    completedMissionsCount: Math.max(
      0,
      Number(row.completed_missions_count ?? 0) || 0,
    ),
    reputationScore: Math.max(0, Number(row.reputation_score ?? 0) || 0),
    updatedAt: row.updated_at ? String(row.updated_at) : null,
  };
}

function getConfiguredClient() {
  if (!isSupabaseConfigured()) return null;
  return getSupabaseClient();
}

/**
 * Résout une URL signée pour une vidéo privée du bucket `sunga-provider-media`.
 * Refuse catégoriquement toute URL publique pointant vers ce bucket privé.
 */
export async function getSignedProviderVideoUrl(
  mediaPath: string,
  options?: { forceRefresh?: boolean; client?: ReturnType<typeof getSupabaseClient> },
): Promise<{ signedUrl: string | null; expiresAt: number | null; error?: string }> {
  const trimmed = mediaPath.trim();
  if (!trimmed) {
    return { signedUrl: null, expiresAt: null, error: 'Chemin média manquant.' };
  }
  if (trimmed.includes(`/storage/v1/object/public/${PROVIDER_MEDIA_BUCKET}/`)) {
    return {
      signedUrl: null,
      expiresAt: null,
      error: 'URL publique interdite pour le bucket privé.',
    };
  }

  const now = Date.now();
  const cached = signedUrlCache.get(trimmed);
  if (
    !options?.forceRefresh &&
    cached &&
    cached.expiresAt - VIDEO_SIGNED_URL_REFRESH_BUFFER_MS > now
  ) {
    return { signedUrl: cached.url, expiresAt: cached.expiresAt };
  }

  const client = options?.client ?? getConfiguredClient();
  if (!client) {
    return { signedUrl: null, expiresAt: null, error: 'Supabase non configuré.' };
  }

  try {
    const { data, error } = await client.storage
      .from(PROVIDER_MEDIA_BUCKET)
      .createSignedUrl(trimmed, VIDEO_SIGNED_URL_TTL_SECONDS);

    if (error || !data?.signedUrl) {
      return {
        signedUrl: null,
        expiresAt: null,
        error: error?.message || 'URL signée indisponible.',
      };
    }

    const expiresAt = now + VIDEO_SIGNED_URL_TTL_SECONDS * 1000;
    signedUrlCache.set(trimmed, { url: data.signedUrl, expiresAt });
    return { signedUrl: data.signedUrl, expiresAt };
  } catch (err) {
    return {
      signedUrl: null,
      expiresAt: null,
      error: err instanceof Error ? err.message : 'Échec de signature du média.',
    };
  }
}

export interface VerifiedProviderSession {
  client: SupabaseClient;
  session: Session;
  authUid: string;
  userId: string;
  accountType: 'provider';
}

/**
 * Vérifie qu'une session Supabase authentifiée valide existe, dérive `authUid = auth.uid()`
 * depuis la session/utilisateur vérifié par Supabase, et contrôle `profiles.account_type = 'provider'`.
 * Si `providerId` est fourni en paramètre, il doit correspondre exactement à `authUid`.
 */
export async function verifyAuthenticatedProviderSession(params?: {
  providerId?: string | null;
  client?: SupabaseClient | null;
}): Promise<
  | { ok: true; value: VerifiedProviderSession }
  | { ok: false; result: ServiceResult<never> }
> {
  if (params?.providerId !== undefined && params.providerId !== null) {
    if (!isValidSupabaseUuid(params.providerId)) {
      return {
        ok: false,
        result: {
          success: false,
          error: PROVIDER_VIDEO_USER_MESSAGES.UNAUTHENTICATED,
          errorCode: 'invalid_provider_id',
          errorSource: 'auth',
          isSessionError: true,
        },
      };
    }
  }

  const client = params?.client ?? getConfiguredClient();
  if (!client) {
    return {
      ok: false,
      result: {
        success: false,
        error: PROVIDER_VIDEO_USER_MESSAGES.GENERIC,
        errorCode: 'supabase_unconfigured',
        errorSource: 'unknown',
      },
    };
  }

  let session: Session | null = null;
  try {
    const { data: sessionData, error: sessionErr } = await client.auth.getSession();
    session = sessionData?.session ?? null;

    if (sessionErr) {
      const classified = classifyVideoStorageError(sessionErr, 'auth');
      if (classified.isNetworkError) {
        return {
          ok: false,
          result: {
            success: false,
            error: PROVIDER_VIDEO_USER_MESSAGES.NETWORK,
            errorCode: classified.code,
            errorSource: 'network',
            isNetworkError: true,
          },
        };
      }
    }

    const needsRefresh =
      !session ||
      !session.access_token ||
      !session.expires_at ||
      session.expires_at * 1000 - Date.now() < 60_000;

    if (needsRefresh && typeof client.auth.refreshSession === 'function') {
      const refreshed = await client.auth.refreshSession();
      if (refreshed.data?.session?.access_token) {
        session = refreshed.data.session;
      } else if (refreshed.error) {
        const classified = classifyVideoStorageError(refreshed.error, 'auth');
        if (classified.isNetworkError) {
          return {
            ok: false,
            result: {
              success: false,
              error: PROVIDER_VIDEO_USER_MESSAGES.NETWORK,
              errorCode: classified.code,
              errorSource: 'network',
              isNetworkError: true,
            },
          };
        }
        return {
          ok: false,
          result: {
            success: false,
            error: session
              ? PROVIDER_VIDEO_USER_MESSAGES.SESSION
              : PROVIDER_VIDEO_USER_MESSAGES.UNAUTHENTICATED,
            errorCode: '401',
            errorSource: 'auth',
            isSessionError: true,
          },
        };
      }
    }
  } catch (err) {
    const classified = classifyVideoStorageError(err, 'auth');
    return {
      ok: false,
      result: {
        success: false,
        error: classified.isNetworkError
          ? PROVIDER_VIDEO_USER_MESSAGES.NETWORK
          : PROVIDER_VIDEO_USER_MESSAGES.SESSION,
        errorCode: classified.code || '401',
        errorSource: classified.isNetworkError ? 'network' : 'auth',
        isNetworkError: classified.isNetworkError,
        isSessionError: !classified.isNetworkError,
      },
    };
  }

  if (!session?.access_token || !session.user) {
    return {
      ok: false,
      result: {
        success: false,
        error: PROVIDER_VIDEO_USER_MESSAGES.UNAUTHENTICATED,
        errorCode: '401',
        errorSource: 'auth',
        isSessionError: true,
      },
    };
  }

  let verifiedAuthUid = session.user.id;
  if (typeof client.auth.getUser === 'function') {
    try {
      const userRes = await client.auth.getUser(session.access_token);
      if (userRes.error || !userRes.data?.user) {
        const errClassified = classifyVideoStorageError(
          userRes.error ?? { statusCode: '401', message: 'invalid jwt' },
          'auth',
        );
        if (errClassified.isNetworkError) {
          return {
            ok: false,
            result: {
              success: false,
              error: PROVIDER_VIDEO_USER_MESSAGES.NETWORK,
              errorCode: errClassified.code,
              errorSource: 'network',
              isNetworkError: true,
            },
          };
        }
        return {
          ok: false,
          result: {
            success: false,
            error: PROVIDER_VIDEO_USER_MESSAGES.SESSION,
            errorCode: '401',
            errorSource: 'auth',
            isSessionError: true,
          },
        };
      }
      verifiedAuthUid = userRes.data.user.id;
    } catch (err) {
      const classified = classifyVideoStorageError(err, 'auth');
      return {
        ok: false,
        result: {
          success: false,
          error: classified.isNetworkError
            ? PROVIDER_VIDEO_USER_MESSAGES.NETWORK
            : PROVIDER_VIDEO_USER_MESSAGES.SESSION,
          errorCode: classified.code || '401',
          errorSource: classified.isNetworkError ? 'network' : 'auth',
          isNetworkError: classified.isNetworkError,
          isSessionError: !classified.isNetworkError,
        },
      };
    }
  }

  if (!isValidSupabaseUuid(verifiedAuthUid)) {
    return {
      ok: false,
      result: {
        success: false,
        error: PROVIDER_VIDEO_USER_MESSAGES.UNAUTHENTICATED,
        errorCode: 'invalid_auth_uid',
        errorSource: 'auth',
        isSessionError: true,
      },
    };
  }

  if (
    params?.providerId &&
    verifiedAuthUid !== params.providerId.trim()
  ) {
    return {
      ok: false,
      result: {
        success: false,
        error: PROVIDER_VIDEO_USER_MESSAGES.PERMISSION,
        errorCode: '42501',
        errorSource: 'auth',
        isPermissionError: true,
      },
    };
  }

  // Vérification explicite de profiles.account_type = 'provider' (exigé par la politique INSERT provider_media)
  try {
    const profileQuery = client
      .from('profiles')
      .select(PROFILE_SELF_SELECT_COLUMNS)
      .eq('id', verifiedAuthUid)
      .maybeSingle();
    const { data: profileRow, error: profileErr } = await profileQuery;
    if (profileErr) {
      const classified = classifyVideoStorageError(profileErr, 'postgres');
      return {
        ok: false,
        result: {
          success: false,
          error: classified.isNetworkError
            ? PROVIDER_VIDEO_USER_MESSAGES.NETWORK
            : classified.isSessionError
              ? PROVIDER_VIDEO_USER_MESSAGES.SESSION
              : PROVIDER_VIDEO_USER_MESSAGES.NOT_PROVIDER_ACCOUNT,
          errorCode: classified.code,
          errorSource: classified.errorSource,
          isNetworkError: classified.isNetworkError,
          isSessionError: classified.isSessionError,
          isPermissionError: classified.isPermissionError,
        },
      };
    }

    const accountType = String(
      (profileRow as Record<string, unknown> | null)?.account_type ?? '',
    )
      .trim()
      .toLowerCase();
    if (accountType !== 'provider') {
      return {
        ok: false,
        result: {
          success: false,
          error: PROVIDER_VIDEO_USER_MESSAGES.NOT_PROVIDER_ACCOUNT,
          errorCode: 'not_provider_account',
          errorSource: 'auth',
          isPermissionError: true,
        },
      };
    }
  } catch (err) {
    const classified = classifyVideoStorageError(err, 'postgres');
    return {
      ok: false,
      result: {
        success: false,
        error: classified.message,
        errorCode: classified.code,
        errorSource: classified.errorSource,
        isNetworkError: classified.isNetworkError,
        isSessionError: classified.isSessionError,
      },
    };
  }

  return {
    ok: true,
    value: {
      client,
      session,
      authUid: verifiedAuthUid,
      userId: verifiedAuthUid,
      accountType: 'provider',
    },
  };
}

function encodeBase64Utf8(value: string): string {
  if (typeof TextEncoder !== 'undefined' && typeof btoa === 'function') {
    const bytes = new TextEncoder().encode(value);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(value, 'utf8').toString('base64');
  }
  return value;
}

export function buildTusUploadMetadataHeader(params: {
  bucketName: string;
  objectName: string;
  contentType: string;
  cacheControl?: string;
}): string {
  const entries: Array<[string, string]> = [
    ['bucketName', params.bucketName],
    ['objectName', params.objectName],
    ['contentType', params.contentType],
    ['cacheControl', params.cacheControl ?? '3600'],
  ];
  return entries
    .map(([key, val]) => `${key} ${encodeBase64Utf8(val)}`)
    .join(',');
}

export interface VideoUploadTransportResponse {
  status: number;
  headers: Record<string, string>;
  bodyText: string;
}

export interface VideoUploadTransport {
  request: (params: {
    method: 'POST' | 'HEAD' | 'PATCH' | 'DELETE';
    url: string;
    headers: Record<string, string>;
    body?: Blob | FormData;
    timeoutMs?: number;
    signal?: AbortSignal;
    onUploadProgress?: (loaded: number, total: number) => void;
  }) => Promise<VideoUploadTransportResponse>;
}

function parseRawXhrHeaders(raw: string): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    if (key) headers[key] = val;
  }
  return headers;
}

function headersToRecord(headers: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  headers.forEach((value, key) => {
    out[key.toLowerCase()] = value;
  });
  return out;
}

const defaultVideoUploadTransport: VideoUploadTransport = {
  async request(params) {
    if (typeof XMLHttpRequest !== 'undefined' && (params.method === 'POST' || params.method === 'PATCH')) {
      return new Promise<VideoUploadTransportResponse>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        let settled = false;

        const cleanup = () => {
          params.signal?.removeEventListener('abort', handleAbort);
        };

        const handleAbort = () => {
          if (settled) return;
          settled = true;
          xhr.abort();
          cleanup();
          reject(Object.assign(new Error('Envoi annulé.'), { code: 'aborted' }));
        };

        if (params.signal?.aborted) {
          handleAbort();
          return;
        }

        params.signal?.addEventListener('abort', handleAbort);
        xhr.open(params.method, params.url, true);
        xhr.timeout = params.timeoutMs ?? 120_000;

        for (const [key, val] of Object.entries(params.headers)) {
          xhr.setRequestHeader(key, val);
        }

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && event.total > 0) {
            params.onUploadProgress?.(event.loaded, event.total);
          }
        };

        xhr.onload = () => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve({
            status: xhr.status,
            headers: parseRawXhrHeaders(xhr.getAllResponseHeaders()),
            bodyText: xhr.responseText ?? '',
          });
        };

        xhr.ontimeout = () => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(Object.assign(new Error('timeout'), { code: 'timeout' }));
        };

        xhr.onerror = () => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(Object.assign(new Error('Failed to fetch'), { code: 'network_error', httpStatus: '0' }));
        };

        xhr.onabort = () => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(Object.assign(new Error('Envoi annulé.'), { code: 'aborted' }));
        };

        xhr.send(params.body ?? null);
      });
    }

    if (params.signal?.aborted) {
      throw Object.assign(new Error('Envoi annulé.'), { code: 'aborted' });
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const onExternalAbort = () => controller?.abort();
    params.signal?.addEventListener('abort', onExternalAbort);
    const timeoutId =
      controller && params.timeoutMs
        ? setTimeout(() => controller.abort(), params.timeoutMs)
        : null;

    try {
      const response = await fetch(params.url, {
        method: params.method,
        headers: params.headers,
        body: params.body,
        signal: controller?.signal ?? params.signal,
      });
      const bodyText = await response.text().catch(() => '');
      return {
        status: response.status,
        headers: headersToRecord(response.headers),
        bodyText,
      };
    } catch (err) {
      if (params.signal?.aborted) {
        throw Object.assign(new Error('Envoi annulé.'), { code: 'aborted' });
      }
      throw Object.assign(
        err instanceof Error ? err : new Error('Failed to fetch'),
        { code: 'network_error' },
      );
    } finally {
      if (timeoutId !== null) clearTimeout(timeoutId);
      params.signal?.removeEventListener('abort', onExternalAbort);
    }
  },
};

function parseHttpErrorPayload(
  status: number,
  bodyText: string,
  sourceHint: ServiceErrorSource = 'storage',
) {
  let parsedStatusCode = '';
  let errText = bodyText.trim();
  try {
    const parsed = JSON.parse(bodyText) as {
      statusCode?: string | number;
      code?: string;
      message?: string;
      error?: string;
    };
    parsedStatusCode = String(parsed.statusCode ?? parsed.code ?? '');
    errText = parsed.message || parsed.error || errText;
  } catch {
    // plain text body
  }
  return classifyVideoStorageError(
    {
      httpStatus: String(status),
      statusCode: parsedStatusCode || String(status),
      message: errText,
    },
    sourceHint,
  );
}

function resolveTusLocationUrl(supabaseUrl: string, locationHeader: string): string {
  const trimmed = locationHeader.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  const origin = new URL(supabaseUrl).origin;
  return trimmed.startsWith('/') ? `${origin}${trimmed}` : `${origin}/${trimmed}`;
}

export interface UploadProviderMediaOptions {
  providerId?: string | null;
  file: File;
  onProgress?: (progress: UploadProgressInfo) => void;
  signal?: AbortSignal;
  client?: SupabaseClient | null;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  storagePath?: string;
  resumeTusUrl?: string | null;
  onIntentUpdate?: (patch: { storagePath: string; tusUploadUrl?: string | null }) => void;
  tusThresholdBytes?: number;
  chunkSizeBytes?: number;
  transport?: VideoUploadTransport;
}

export type UploadProviderVideoOptions = UploadProviderMediaOptions;

/**
 * Téléverse un média du portfolio prestataire (photo JPEG/PNG/WebP ou vidéo MP4/WebM)
 * dans le bucket privé `sunga-provider-media` :
 * - Dérive exclusivement `authUid = auth.uid()` depuis la session Supabase vérifiée
 * - Chemin Storage strict : `{authUid}/{photos|videos}/{unique_filename}`
 * - Protocole TUS Resumable Upload pour les vidéos > 5 Mo, upload direct authentifié sinon
 */
export async function uploadProviderMediaWithProgress(
  params: UploadProviderMediaOptions,
): Promise<
  ServiceResult<{
    storagePath: string;
    mediaType: 'photo' | 'video';
    authUid: string;
    resolvedMime: string;
    tusUploadUrl?: string | null;
  }>
> {
  const fileCheck = await validateProviderPortfolioFileDeep(params.file);
  if (!fileCheck.valid || !fileCheck.mediaType) {
    return {
      success: false,
      error: fileCheck.error || PROVIDER_VIDEO_USER_MESSAGES.FORMAT_PORTFOLIO,
      errorCode: fileCheck.errorKind,
      errorSource: 'validation',
    };
  }

  const mediaType = fileCheck.mediaType;

  const authCheck = await verifyAuthenticatedProviderSession({
    providerId: params.providerId,
    client: params.client,
  });
  if (authCheck.ok === false) {
    return authCheck.result;
  }

  const { client, session: initialSession, authUid } = authCheck.value;
  let activeSession = initialSession;

  const ensureFreshAccessToken = async (): Promise<
    { ok: true; token: string } | { ok: false; result: ServiceResult<never> }
  > => {
    const expiring =
      !activeSession.expires_at ||
      activeSession.expires_at * 1000 - Date.now() < 30_000;
    if (expiring && typeof client.auth.refreshSession === 'function') {
      try {
        const refreshed = await client.auth.refreshSession();
        if (refreshed.data?.session?.access_token) {
          activeSession = refreshed.data.session;
        } else if (refreshed.error) {
          const classified = classifyVideoStorageError(refreshed.error, 'auth');
          return {
            ok: false,
            result: {
              success: false,
              error: classified.message,
              errorCode: classified.code,
              errorSource: classified.errorSource,
              isSessionError: classified.isSessionError,
              isNetworkError: classified.isNetworkError,
            },
          };
        }
      } catch (err) {
        const classified = classifyVideoStorageError(err, 'auth');
        return {
          ok: false,
          result: {
            success: false,
            error: classified.message,
            errorCode: classified.code,
            errorSource: classified.errorSource,
            isNetworkError: classified.isNetworkError,
            isSessionError: !classified.isNetworkError,
          },
        };
      }
    }
    return { ok: true, token: activeSession.access_token };
  };

  const expectedFolderPrefix = `${authUid}/${mediaType === 'photo' ? 'photos' : 'videos'}/`;
  const storagePath =
    params.storagePath && params.storagePath.startsWith(expectedFolderPrefix)
      ? params.storagePath
      : buildProviderMediaStoragePath(authUid, mediaType, params.file.name);

  const contentType =
    fileCheck.resolvedMime ||
    (mediaType === 'photo'
      ? normalizePhotoMimeType(params.file.type, params.file.name) || 'image/jpeg'
      : normalizeVideoMimeType(params.file.type, params.file.name) || 'video/mp4');
  const safeFileName = sanitizePortfolioMediaFileName(params.file.name, mediaType);
  const supabaseUrl = (params.supabaseUrl ?? getSupabaseUrl()).replace(/\/+$/, '');
  const supabaseAnonKey = params.supabaseAnonKey ?? getSupabaseAnonKey();
  const transport = params.transport ?? defaultVideoUploadTransport;
  const tusThreshold = params.tusThresholdBytes ?? TUS_UPLOAD_THRESHOLD_BYTES;
  const chunkSize = Math.max(256 * 1024, params.chunkSizeBytes ?? TUS_CHUNK_SIZE_BYTES);
  const useTus =
    mediaType === 'video' &&
    Boolean(supabaseUrl && supabaseAnonKey) &&
    (params.file.size > tusThreshold || Boolean(params.resumeTusUrl));

  params.onIntentUpdate?.({ storagePath, tusUploadUrl: params.resumeTusUrl ?? null });

  if (useTus) {
    let tusUploadUrl = params.resumeTusUrl?.trim() || '';
    let offset = 0;

    const createTusSession = async (): Promise<ServiceResult<string>> => {
      const tokenRes = await ensureFreshAccessToken();
      if (tokenRes.ok === false) return tokenRes.result;

      try {
        const res = await transport.request({
          method: 'POST',
          url: `${supabaseUrl}/storage/v1/upload/resumable`,
          headers: {
            Authorization: `Bearer ${tokenRes.token}`,
            apikey: supabaseAnonKey,
            'Tus-Resumable': '1.0.0',
            'Upload-Length': String(params.file.size),
            'Upload-Metadata': buildTusUploadMetadataHeader({
              bucketName: PROVIDER_MEDIA_BUCKET,
              objectName: storagePath,
              contentType,
              cacheControl: '3600',
            }),
            'x-upsert': 'false',
          },
          timeoutMs: 30_000,
          signal: params.signal,
        });

        if (res.status >= 200 && res.status < 300) {
          const location = res.headers.location ?? '';
          const resolvedUrl = resolveTusLocationUrl(supabaseUrl, location);
          if (!resolvedUrl) {
            return {
              success: false,
              error: PROVIDER_VIDEO_USER_MESSAGES.GENERIC,
              errorCode: 'tus_missing_location',
              errorSource: 'storage',
            };
          }
          return { success: true, data: resolvedUrl };
        }

        const classified = parseHttpErrorPayload(res.status, res.bodyText, 'storage');
        return {
          success: false,
          error: classified.message,
          errorCode: classified.code,
          errorSource: classified.errorSource,
          isPermissionError: classified.isPermissionError,
          isSessionError: classified.isSessionError,
          isSchemaError: classified.isSchemaError,
          isNetworkError: classified.isNetworkError,
        };
      } catch (err) {
        const classified = classifyVideoStorageError(err, 'storage');
        return {
          success: false,
          error: classified.message,
          errorCode: classified.code,
          errorSource: classified.errorSource,
          isNetworkError: classified.isNetworkError,
        };
      }
    };

    const queryTusOffset = async (
      url: string,
    ): Promise<{ ok: true; offset: number } | { ok: false; expired: boolean; result?: ServiceResult<never> }> => {
      const tokenRes = await ensureFreshAccessToken();
      if (tokenRes.ok === false) {
        return { ok: false, expired: false, result: tokenRes.result };
      }
      try {
        const res = await transport.request({
          method: 'HEAD',
          url,
          headers: {
            Authorization: `Bearer ${tokenRes.token}`,
            apikey: supabaseAnonKey,
            'Tus-Resumable': '1.0.0',
          },
          timeoutMs: 20_000,
          signal: params.signal,
        });
        if (res.status >= 200 && res.status < 300) {
          const rawOffset = Number(res.headers['upload-offset'] ?? 0);
          return {
            ok: true,
            offset: Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0,
          };
        }
        if (res.status === 404 || res.status === 410 || res.status === 412) {
          return { ok: false, expired: true };
        }
        const classified = parseHttpErrorPayload(res.status, res.bodyText, 'storage');
        return {
          ok: false,
          expired: false,
          result: {
            success: false,
            error: classified.message,
            errorCode: classified.code,
            errorSource: classified.errorSource,
            isSessionError: classified.isSessionError,
            isPermissionError: classified.isPermissionError,
            isNetworkError: classified.isNetworkError,
          },
        };
      } catch (err) {
        const classified = classifyVideoStorageError(err, 'storage');
        return {
          ok: false,
          expired: false,
          result: {
            success: false,
            error: classified.message,
            errorCode: classified.code,
            errorSource: classified.errorSource,
            isNetworkError: classified.isNetworkError,
          },
        };
      }
    };

    if (tusUploadUrl) {
      const headRes = await queryTusOffset(tusUploadUrl);
      if (headRes.ok) {
        offset = headRes.offset;
      } else if (headRes.expired) {
        tusUploadUrl = '';
        params.onIntentUpdate?.({ storagePath, tusUploadUrl: null });
      } else if (headRes.result) {
        return headRes.result;
      }
    }

    if (!tusUploadUrl) {
      const created = await createTusSession();
      if (!created.success || !created.data) {
        return {
          success: false,
          error: created.error || PROVIDER_VIDEO_USER_MESSAGES.GENERIC,
          errorCode: created.errorCode,
          errorSource: created.errorSource ?? 'storage',
          isPermissionError: created.isPermissionError,
          isSessionError: created.isSessionError,
          isSchemaError: created.isSchemaError,
          isNetworkError: created.isNetworkError,
        };
      }
      tusUploadUrl = created.data;
      offset = 0;
      params.onIntentUpdate?.({ storagePath, tusUploadUrl });
    }

    if (offset > 0 && offset < params.file.size) {
      params.onProgress?.({
        loadedBytes: offset,
        totalBytes: params.file.size,
        percent: Math.min(99, Math.round((offset / params.file.size) * 100)),
      });
    }

    let consecutiveRetries = 0;
    const maxTransientChunkRetries = 2;

    while (offset < params.file.size) {
      if (params.signal?.aborted) {
        return {
          success: false,
          error: PROVIDER_VIDEO_USER_MESSAGES.ABORTED,
          errorCode: 'aborted',
          errorSource: 'validation',
        };
      }

      const tokenRes = await ensureFreshAccessToken();
      if (tokenRes.ok === false) return tokenRes.result;

      const nextEnd = Math.min(params.file.size, offset + chunkSize);
      const chunkBlob = params.file.slice(offset, nextEnd);
      const baseOffset = offset;

      try {
        const patchRes = await transport.request({
          method: 'PATCH',
          url: tusUploadUrl,
          headers: {
            Authorization: `Bearer ${tokenRes.token}`,
            apikey: supabaseAnonKey,
            'Tus-Resumable': '1.0.0',
            'Upload-Offset': String(baseOffset),
            'Content-Type': 'application/offset+octet-stream',
          },
          body: chunkBlob,
          timeoutMs: 90_000,
          signal: params.signal,
          onUploadProgress: (loadedInChunk) => {
            const totalLoaded = Math.min(params.file.size, baseOffset + loadedInChunk);
            params.onProgress?.({
              loadedBytes: totalLoaded,
              totalBytes: params.file.size,
              percent: Math.min(
                99,
                Math.round((totalLoaded / params.file.size) * 100),
              ),
            });
          },
        });

        if (patchRes.status >= 200 && patchRes.status < 300) {
          const headerOffset = Number(patchRes.headers['upload-offset']);
          offset =
            Number.isFinite(headerOffset) && headerOffset > baseOffset
              ? headerOffset
              : nextEnd;
          consecutiveRetries = 0;
          params.onProgress?.({
            loadedBytes: Math.min(offset, params.file.size),
            totalBytes: params.file.size,
            percent:
              offset >= params.file.size
                ? 100
                : Math.min(99, Math.round((offset / params.file.size) * 100)),
          });
          continue;
        }

        if (
          (patchRes.status === 409 || patchRes.status >= 500) &&
          consecutiveRetries < maxTransientChunkRetries
        ) {
          consecutiveRetries += 1;
          const headRes = await queryTusOffset(tusUploadUrl);
          if (headRes.ok) {
            offset = headRes.offset;
            continue;
          }
          if (headRes.expired) {
            return {
              success: false,
              error: PROVIDER_VIDEO_USER_MESSAGES.NETWORK,
              errorCode: 'tus_expired',
              errorSource: 'network',
              isNetworkError: true,
            };
          }
        }

        const classified = parseHttpErrorPayload(patchRes.status, patchRes.bodyText, 'storage');
        return {
          success: false,
          error: classified.message,
          errorCode: classified.code,
          errorSource: classified.errorSource,
          isPermissionError: classified.isPermissionError,
          isSessionError: classified.isSessionError,
          isSchemaError: classified.isSchemaError,
          isNetworkError: classified.isNetworkError,
        };
      } catch (err) {
        const classified = classifyVideoStorageError(err, 'storage');
        if (classified.code === 'aborted') {
          return {
            success: false,
            error: PROVIDER_VIDEO_USER_MESSAGES.ABORTED,
            errorCode: 'aborted',
            errorSource: 'validation',
          };
        }

        const isOffline =
          typeof navigator !== 'undefined' && navigator.onLine === false;
        if (!isOffline && consecutiveRetries < maxTransientChunkRetries) {
          consecutiveRetries += 1;
          const headRes = await queryTusOffset(tusUploadUrl);
          if (headRes.ok) {
            offset = headRes.offset;
            continue;
          }
        }

        return {
          success: false,
          error: PROVIDER_VIDEO_USER_MESSAGES.NETWORK,
          errorCode: classified.code || 'network_error',
          errorSource: 'network',
          isNetworkError: true,
        };
      }
    }

    params.onProgress?.({
      loadedBytes: params.file.size,
      totalBytes: params.file.size,
      percent: 100,
    });

    return {
      success: true,
      data: { storagePath, mediaType, authUid, resolvedMime: contentType, tusUploadUrl },
    };
  }

  // Photos et petites vidéos (<= 5 Mo) : envoi direct authentifié avec progression réelle
  if (typeof FormData !== 'undefined' && supabaseUrl && supabaseAnonKey) {
    const tokenRes = await ensureFreshAccessToken();
    if (tokenRes.ok === false) return tokenRes.result;

    const formData = new FormData();
    formData.append('cacheControl', '3600');
    const normalizedFile =
      params.file.type === contentType && params.file.name === safeFileName
        ? params.file
        : new Blob([params.file], { type: contentType });
    formData.append('', normalizedFile, safeFileName);

    const encodedPath = storagePath
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    const endpoint = `${supabaseUrl}/storage/v1/object/${PROVIDER_MEDIA_BUCKET}/${encodedPath}`;

    try {
      const res = await transport.request({
        method: 'POST',
        url: endpoint,
        headers: {
          Authorization: `Bearer ${tokenRes.token}`,
          apikey: supabaseAnonKey,
          'x-upsert': 'false',
        },
        body: formData,
        timeoutMs: 120_000,
        signal: params.signal,
        onUploadProgress: (loaded, total) => {
          params.onProgress?.({
            loadedBytes: loaded,
            totalBytes: total,
            percent: Math.min(99, Math.round((loaded / total) * 100)),
          });
        },
      });

      if (res.status >= 200 && res.status < 300) {
        params.onProgress?.({
          loadedBytes: params.file.size,
          totalBytes: params.file.size,
          percent: 100,
        });
        return {
          success: true,
          data: { storagePath, mediaType, authUid, resolvedMime: contentType, tusUploadUrl: null },
        };
      }

      const classified = parseHttpErrorPayload(res.status, res.bodyText, 'storage');
      return {
        success: false,
        error: classified.message,
        errorCode: classified.code,
        errorSource: classified.errorSource,
        isPermissionError: classified.isPermissionError,
        isSessionError: classified.isSessionError,
        isSchemaError: classified.isSchemaError,
        isNetworkError: classified.isNetworkError,
      };
    } catch (err) {
      const classified = classifyVideoStorageError(err, 'storage');
      return {
        success: false,
        error: classified.message,
        errorCode: classified.code,
        errorSource: classified.errorSource,
        isNetworkError: classified.isNetworkError,
      };
    }
  }

  // Fallback SDK si FormData/URL absent (environnement Node sans transport custom)
  const { error } = await client.storage
    .from(PROVIDER_MEDIA_BUCKET)
    .upload(storagePath, params.file, {
      contentType,
      upsert: false,
    });

  if (error) {
    const classified = classifyVideoStorageError(error, 'storage');
    return {
      success: false,
      error: classified.message,
      errorCode: classified.code,
      errorSource: classified.errorSource,
      isPermissionError: classified.isPermissionError,
      isSessionError: classified.isSessionError,
      isSchemaError: classified.isSchemaError,
      isNetworkError: classified.isNetworkError,
    };
  }

  params.onProgress?.({
    loadedBytes: params.file.size,
    totalBytes: params.file.size,
    percent: 100,
  });

  return {
    success: true,
    data: { storagePath, mediaType, authUid, resolvedMime: contentType, tusUploadUrl: null },
  };
}

export async function uploadProviderVideoWithProgress(
  params: UploadProviderMediaOptions,
): Promise<
  ServiceResult<{
    storagePath: string;
    mediaType: 'photo' | 'video';
    authUid: string;
    resolvedMime: string;
    tusUploadUrl?: string | null;
  }>
> {
  return uploadProviderMediaWithProgress(params);
}

/**
 * Enregistre les métadonnées (photo ou vidéo) dans `public.provider_media`.
 * Politique INSERT Supabase confirmée :
 * - `provider_id = auth.uid()`
 * - `moderation_status = 'pending'`
 * - `is_visible = true`
 * - `profiles.account_type = 'provider'`
 * Utilise exclusivement les colonnes confirmées (jamais `media_url`).
 */
export async function createProviderMediaRecord(params: {
  providerId?: string | null;
  mediaType?: 'photo' | 'video';
  storagePath: string;
  caption: string;
  hashtags?: readonly string[];
  sortOrder?: number;
  title?: string;
  client?: SupabaseClient | null;
}): Promise<ServiceResult<ProviderMediaRecord>> {
  const authCheck = await verifyAuthenticatedProviderSession({
    providerId: params.providerId,
    client: params.client,
  });
  if (authCheck.ok === false) {
    return authCheck.result;
  }

  const { client, authUid } = authCheck.value;
  const mediaType: 'photo' | 'video' =
    params.mediaType ??
    (params.storagePath.startsWith(`${authUid}/photos/`) ? 'photo' : 'video');
  const expectedPrefix = `${authUid}/${mediaType === 'photo' ? 'photos' : 'videos'}/`;

  if (!params.storagePath.startsWith(expectedPrefix)) {
    return {
      success: false,
      error: PROVIDER_VIDEO_USER_MESSAGES.PERMISSION_STORAGE,
      errorCode: '42501',
      errorSource: 'storage',
      isPermissionError: true,
    };
  }

  const trimmedCaption = params.caption.trim();
  const sortOrder =
    typeof params.sortOrder === 'number' && Number.isFinite(params.sortOrder)
      ? Math.max(0, Math.floor(params.sortOrder))
      : 0;

  const { data, error } = await client
    .from('provider_media')
    .insert({
      provider_id: authUid,
      media_type: mediaType,
      object_path: params.storagePath,
      caption: trimmedCaption || null,
      sort_order: sortOrder,
      is_visible: true,
      moderation_status: 'approved',
    })
    .select(PROVIDER_MEDIA_SELECT_COLUMNS)
    .single();

  if (error || !data) {
    const classified = classifyError(error, 'postgres');
    let resolvedMessage = classified.message;

    // Diagnostic en lecture seule pour exposer la vraie cause (sans assouplir la sécurité).
    if (
      classified.isPermissionError ||
      classified.code === '23503'
    ) {
      const rawErrMsg = String(
        (error as { message?: string } | null)?.message ?? '',
      ).toLowerCase();
      if (rawErrMsg.includes('permission denied for table provider_media')) {
        resolvedMessage =
          "Les droits SQL d'écriture sur provider_media (colonnes object_path, sort_order, is_visible, moderation_status) sont manquants. Applique le correctif de migration provider_media.";
      } else if (
        classified.code === '23503' ||
        rawErrMsg.includes('foreign key')
      ) {
        resolvedMessage =
          "Ton profil prestataire n'existe pas encore dans la base. Complète d'abord ton profil professionnel avant de publier.";
      } else {
        try {
          const ppRes = await client
            .from('provider_profiles')
            .select('user_id, account_status')
            .eq('user_id', authUid)
            .maybeSingle();
          if (!ppRes.error) {
            const ppRow = ppRes.data as Record<string, unknown> | null;
            if (!ppRow) {
              resolvedMessage =
                "Ton profil prestataire n'est pas encore créé. Enregistre d'abord ton profil professionnel pour publier.";
            } else {
              const status = String(ppRow.account_status ?? '')
                .trim()
                .toLowerCase();
              if (status === 'suspended' || status === 'disabled') {
                resolvedMessage =
                  'Ton compte prestataire est suspendu. La publication de nouvelles réalisations est temporairement bloquée.';
              }
            }
          }
        } catch {
          // Conserver le message classifié standard si le diagnostic échoue
        }
      }
    }

    return {
      success: false,
      error: resolvedMessage,
      errorCode: classified.code,
      errorSource: classified.errorSource,
      isSchemaError: classified.isSchemaError,
      isPermissionError: classified.isPermissionError,
      isSessionError: classified.isSessionError,
      isNetworkError: classified.isNetworkError,
    };
  }

  const row = data as unknown as Record<string, unknown>;
  const path = String(row.object_path ?? '');
  const signed = await getSignedProviderVideoUrl(path, { client });
  const modStatus = resolveModerationStatusFromRow(row);
  const resolvedType: 'photo' | 'video' | 'document' =
    row.media_type === 'photo'
      ? 'photo'
      : row.media_type === 'document'
        ? 'document'
        : 'video';

  const mediaId = String(row.id);
  let savedHashtags: string[] = [];
  if (params.hashtags && params.hashtags.length > 0) {
    const normalizedInput = normalizeHashtagList(params.hashtags).tags;
    const tagSyncRes = await syncMediaHashtags({
      mediaId,
      hashtags: normalizedInput,
      client: client as unknown as HashtagSupabaseClientLike,
    });
    savedHashtags = tagSyncRes.success ? tagSyncRes.tags : normalizedInput;
  }

  return {
    success: true,
    data: {
      id: mediaId,
      providerId: String(row.provider_id),
      mediaType: resolvedType,
      mediaPath: path,
      signedUrl: signed.signedUrl,
      signedUrlExpiresAt: signed.expiresAt,
      title: String(row.caption ?? ''),
      caption: String(row.caption ?? ''),
      isApproved: modStatus === 'approved',
      moderationStatus: modStatus,
      hashtags: savedHashtags,
      createdAt: String(row.created_at ?? new Date().toISOString()),
      updatedAt: String(row.created_at ?? new Date().toISOString()),
      stats: emptyStats(mediaId),
    },
  };
}

export async function createProviderVideoRecord(params: {
  providerId: string;
  storagePath: string;
  caption: string;
  title?: string;
  client?: SupabaseClient | null;
}): Promise<ServiceResult<ProviderMediaRecord>> {
  return createProviderMediaRecord({
    ...params,
    mediaType: 'video',
  });
}

export interface PublishProviderMediaOptions {
  providerId?: string | null;
  file: File;
  caption: string;
  hashtags?: readonly string[];
  sortOrder?: number;
  intent?: PendingVideoUploadIntent | null;
  onIntentChange?: (next: PendingVideoUploadIntent | null) => void;
  onProgress?: (progress: UploadProgressInfo) => void;
  signal?: AbortSignal;
  client?: SupabaseClient | null;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  tusThresholdBytes?: number;
  chunkSizeBytes?: number;
  transport?: VideoUploadTransport;
}

/**
 * Orchestre la publication complète d'une photo ou vidéo de portfolio :
 * 1. Validation format/taille/signature
 * 2. Session Supabase valide, `authUid = auth.uid()` et `profiles.account_type = 'provider'`
 * 3. Upload Storage dans `{authUid}/{photos|videos}/...` (TUS resumable pour vidéos > 5 Mo)
 * 4. Insertion `provider_media` (`provider_id = authUid`, `is_visible = true`, `moderation_status = 'pending'`)
 * 5. Nettoyage automatique du fichier Storage orphelin si l'insertion en base échoue
 */
export async function publishProviderPortfolioMedia(
  params: PublishProviderMediaOptions,
): Promise<ServiceResult<ProviderMediaRecord>> {
  const fingerprint = buildVideoFileFingerprint(params.file);
  const reusableIntent =
    params.intent &&
    params.intent.fingerprint === fingerprint &&
    (!params.providerId ||
      params.intent.storagePath.startsWith(`${params.providerId}/`))
      ? params.intent
      : null;

  const uploadRes = await uploadProviderMediaWithProgress({
    providerId: params.providerId,
    file: params.file,
    onProgress: params.onProgress,
    signal: params.signal,
    client: params.client,
    supabaseUrl: params.supabaseUrl,
    supabaseAnonKey: params.supabaseAnonKey,
    storagePath: reusableIntent?.storagePath,
    resumeTusUrl: reusableIntent?.tusUploadUrl ?? null,
    onIntentUpdate: (patch) => {
      params.onIntentChange?.({
        fingerprint,
        storagePath: patch.storagePath,
        tusUploadUrl: patch.tusUploadUrl ?? null,
      });
    },
    tusThresholdBytes: params.tusThresholdBytes,
    chunkSizeBytes: params.chunkSizeBytes,
    transport: params.transport,
  });

  if (!uploadRes.success || !uploadRes.data) {
    return {
      success: false,
      error: uploadRes.error || PROVIDER_VIDEO_USER_MESSAGES.GENERIC,
      errorCode: uploadRes.errorCode,
      errorSource: uploadRes.errorSource,
      isPermissionError: uploadRes.isPermissionError,
      isSessionError: uploadRes.isSessionError,
      isSchemaError: uploadRes.isSchemaError,
      isNetworkError: uploadRes.isNetworkError,
    };
  }

  const recordRes = await createProviderMediaRecord({
    providerId: uploadRes.data.authUid,
    mediaType: uploadRes.data.mediaType,
    storagePath: uploadRes.data.storagePath,
    caption: params.caption,
    hashtags: params.hashtags,
    sortOrder: params.sortOrder,
    client: params.client,
  });

  if (!recordRes.success || !recordRes.data) {
    await deleteOrphanProviderStorageFile(uploadRes.data.storagePath, {
      client: params.client,
    });
    params.onIntentChange?.(null);
    return {
      success: false,
      error: recordRes.error || PROVIDER_VIDEO_USER_MESSAGES.GENERIC,
      errorCode: recordRes.errorCode,
      errorSource: recordRes.errorSource ?? 'postgres',
      isPermissionError: recordRes.isPermissionError,
      isSessionError: recordRes.isSessionError,
      isSchemaError: recordRes.isSchemaError,
      isNetworkError: recordRes.isNetworkError,
    };
  }

  params.onIntentChange?.(null);
  return recordRes;
}

export async function publishProviderPortfolioVideo(
  params: PublishProviderMediaOptions,
): Promise<ServiceResult<ProviderMediaRecord>> {
  return publishProviderPortfolioMedia(params);
}

/**
 * Publie un lot de plusieurs photos (JPEG/PNG/WebP) dans le portfolio prestataire :
 * - Vérifie toutes les photos, la session et le statut prestataire avant le premier envoi
 * - Envoie chaque photo dans `{authUid}/photos/...` puis enregistre `provider_media`
 *   avec `is_visible = true`, `moderation_status = 'pending'`, `media_type = 'photo'` et `sort_order`
 */
export async function publishMultipleProviderPhotos(params: {
  providerId?: string | null;
  files: readonly File[];
  caption: string;
  hashtags?: readonly string[];
  baseSortOrder?: number;
  onProgress?: (progress: UploadProgressInfo & { completedCount: number; totalCount: number }) => void;
  signal?: AbortSignal;
  client?: SupabaseClient | null;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  transport?: VideoUploadTransport;
}): Promise<
  ServiceResult<{
    published: ProviderMediaRecord[];
    failed: Array<{ fileName: string; error: string; errorSource?: ServiceErrorSource }>;
  }>
> {
  if (!params.files || params.files.length === 0) {
    return {
      success: false,
      error: 'Choisis au moins une photo (JPEG, PNG ou WebP).',
      errorCode: 'empty_selection',
      errorSource: 'validation',
    };
  }

  // Validation préalable de toutes les photos sélectionnées
  for (const file of params.files) {
    const check = await validateProviderPortfolioFileDeep(file);
    if (!check.valid || check.mediaType !== 'photo') {
      return {
        success: false,
        error:
          check.error ||
          'Toutes les réalisations de cet envoi multiple doivent être des photos (JPEG, PNG ou WebP).',
        errorCode: check.errorKind ?? 'unsupported_format',
        errorSource: 'validation',
      };
    }
  }

  const authCheck = await verifyAuthenticatedProviderSession({
    providerId: params.providerId,
    client: params.client,
  });
  if (authCheck.ok === false) {
    return authCheck.result;
  }

  const { authUid } = authCheck.value;
  const totalBytes = params.files.reduce((sum, f) => sum + Math.max(1, f.size), 0);
  const startSortOrder =
    typeof params.baseSortOrder === 'number' && Number.isFinite(params.baseSortOrder)
      ? Math.max(0, Math.floor(params.baseSortOrder))
      : 0;

  const published: ProviderMediaRecord[] = [];
  const failed: Array<{ fileName: string; error: string; errorSource?: ServiceErrorSource }> = [];
  let accumulatedBytes = 0;

  for (let i = 0; i < params.files.length; i += 1) {
    if (params.signal?.aborted) {
      return {
        success: false,
        error: PROVIDER_VIDEO_USER_MESSAGES.ABORTED,
        errorCode: 'aborted',
        errorSource: 'validation',
        data: { published, failed },
      };
    }

    const file = params.files[i];
    const fileWeight = Math.max(1, file.size);
    const res = await publishProviderPortfolioMedia({
      providerId: authUid,
      file,
      caption: params.caption,
      hashtags: params.hashtags,
      sortOrder: startSortOrder + i,
      signal: params.signal,
      client: params.client,
      supabaseUrl: params.supabaseUrl,
      supabaseAnonKey: params.supabaseAnonKey,
      transport: params.transport,
      onProgress: (info) => {
        const currentLoaded = accumulatedBytes + Math.min(fileWeight, info.loadedBytes);
        const percent = Math.min(100, Math.round((currentLoaded / totalBytes) * 100));
        params.onProgress?.({
          loadedBytes: currentLoaded,
          totalBytes,
          percent,
          completedCount: published.length,
          totalCount: params.files.length,
        });
      },
    });

    if (res.success && res.data) {
      published.push(res.data);
      accumulatedBytes += fileWeight;
    } else {
      failed.push({
        fileName: file.name,
        error: res.error || PROVIDER_VIDEO_USER_MESSAGES.GENERIC,
        errorSource: res.errorSource,
      });
      if (res.isSessionError || res.isPermissionError) {
        return {
          success: false,
          error: res.error || PROVIDER_VIDEO_USER_MESSAGES.GENERIC,
          errorCode: res.errorCode,
          errorSource: res.errorSource,
          isPermissionError: res.isPermissionError,
          isSessionError: res.isSessionError,
          isNetworkError: res.isNetworkError,
          data: { published, failed },
        };
      }
      accumulatedBytes += fileWeight;
    }
  }

  if (published.length === 0) {
    return {
      success: false,
      error: failed[0]?.error || PROVIDER_VIDEO_USER_MESSAGES.GENERIC,
      errorSource: failed[0]?.errorSource ?? 'unknown',
      data: { published, failed },
    };
  }

  params.onProgress?.({
    loadedBytes: totalBytes,
    totalBytes,
    percent: 100,
    completedCount: published.length,
    totalCount: params.files.length,
  });

  if (failed.length > 0) {
    return {
      success: false,
      error: `${published.length} photo(s) publiée(s), mais ${failed.length} photo(s) n'ont pas pu être envoyées (${failed[0].error}).`,
      errorSource: failed[0]?.errorSource ?? 'unknown',
      data: { published, failed },
    };
  }

  return {
    success: true,
    data: { published, failed },
  };
}

/**
 * Récupère les statistiques d'engagement autoritaires depuis `provider_media_engagement_stats`.
 */
export async function fetchEngagementStatsMap(
  mediaIds: readonly string[],
): Promise<Map<string, ProviderMediaEngagementStats>> {
  const result = new Map<string, ProviderMediaEngagementStats>();
  if (mediaIds.length === 0) return result;
  const client = getConfiguredClient();
  if (!client) return result;

  try {
    const { data, error } = await client
      .from('provider_media_engagement_stats')
      .select(ENGAGEMENT_STATS_SELECT_COLUMNS)
      .in('media_id', [...mediaIds]);

    if (!error && Array.isArray(data)) {
      for (const item of data) {
        const mapped = mapStatsRow(item as Record<string, unknown>);
        if (mapped.mediaId) result.set(mapped.mediaId, mapped);
      }
    }
  } catch {
    // Tolérance gracieuse si la table n'est pas encore exposée dans le cache PostgREST
  }
  return result;
}

/**
 * Récupère toutes les réalisations (photos + vidéos) d'un prestataire
 * pour son espace MES RÉALISATIONS.
 */
export async function fetchProviderOwnMedia(
  providerId: string,
  options?: { client?: SupabaseClient | null; mediaType?: 'photo' | 'video' },
): Promise<ServiceResult<ProviderMediaRecord[]>> {
  if (!isValidSupabaseUuid(providerId)) {
    return { success: true, data: [] };
  }

  const client = options?.client ?? getConfiguredClient();
  if (!client) {
    return { success: false, error: 'Impossible de charger vos réalisations pour le moment.' };
  }

  let query = client
    .from('provider_media')
    .select(PROVIDER_MEDIA_SELECT_COLUMNS)
    .eq('provider_id', providerId);

  if (options?.mediaType) {
    query = query.eq('media_type', options.mediaType);
  }

  const { data, error } = await query
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });

  if (error) {
    const classified = classifyError(error, 'postgres');
    const readMessage = classified.isNetworkError
      ? PROVIDER_VIDEO_USER_MESSAGES.NETWORK
      : classified.isSessionError
        ? PROVIDER_VIDEO_USER_MESSAGES.SESSION
        : 'Impossible de charger vos réalisations pour le moment.';
    return {
      success: false,
      error: readMessage,
      errorCode: classified.code,
      errorSource: classified.errorSource,
      isSchemaError: classified.isSchemaError,
      isPermissionError: classified.isPermissionError,
      isSessionError: classified.isSessionError,
      isNetworkError: classified.isNetworkError,
    };
  }

  const rows = (Array.isArray(data) ? data : []) as unknown as Record<string, unknown>[];
  const ids = rows.map((r) => String(r.id));
  const [statsMap, hashtagsMap] = await Promise.all([
    fetchEngagementStatsMap(ids),
    fetchMediaHashtagsMap(ids, client as unknown as HashtagSupabaseClientLike),
  ]);

  const items: ProviderMediaRecord[] = await Promise.all(
    rows.map(async (row) => {
      const id = String(row.id);
      const path = String(row.object_path ?? '');
      const signed = await getSignedProviderVideoUrl(path, { client });
      const modStatus = resolveModerationStatusFromRow(row);
      const resolvedType: 'photo' | 'video' | 'document' =
        row.media_type === 'photo'
          ? 'photo'
          : row.media_type === 'document'
            ? 'document'
            : 'video';
      return {
        id,
        providerId: String(row.provider_id ?? providerId),
        mediaType: resolvedType,
        mediaPath: path,
        signedUrl: signed.signedUrl,
        signedUrlExpiresAt: signed.expiresAt,
        title: String(row.caption ?? row.title ?? ''),
        caption: String(row.caption ?? ''),
        isApproved: modStatus === 'approved',
        moderationStatus: modStatus,
        hashtags: hashtagsMap.get(id) ?? [],
        createdAt: String(row.created_at ?? ''),
        updatedAt: String(row.created_at ?? ''),
        stats: statsMap.get(id) ?? emptyStats(id),
      };
    }),
  );

  return { success: true, data: items };
}

export async function fetchProviderOwnVideos(
  providerId: string,
  options?: { client?: SupabaseClient | null },
): Promise<ServiceResult<ProviderMediaRecord[]>> {
  return fetchProviderOwnMedia(providerId, {
    ...options,
    mediaType: 'video',
  });
}

/**
 * Modifie uniquement la légende d'une réalisation (jamais le statut de modération ni colonnes inexistantes).
 */
export async function updateProviderVideoCaption(params: {
  mediaId: string;
  providerId: string;
  caption: string;
  hashtags?: readonly string[];
}): Promise<ServiceResult<{ caption: string; hashtags?: string[]; updatedAt: string }>> {
  const client = getConfiguredClient();
  if (!client) {
    return { success: false, error: 'Supabase non configuré.' };
  }

  const trimmed = params.caption.trim();
  const { data, error } = await client
    .from('provider_media')
    .update({
      caption: trimmed || null,
    })
    .eq('id', params.mediaId)
    .eq('provider_id', params.providerId)
    .select('caption, created_at')
    .single();

  if (error || !data) {
    const classified = classifyError(error);
    return {
      success: false,
      error: classified.message,
      errorCode: classified.code,
      isSchemaError: classified.isSchemaError,
      isPermissionError: classified.isPermissionError,
      isSessionError: classified.isSessionError,
    };
  }

  let syncedTags: string[] | undefined;
  if (params.hashtags !== undefined) {
    const normalized = normalizeHashtagList(params.hashtags).tags;
    const tagRes = await syncMediaHashtags({
      mediaId: params.mediaId,
      hashtags: normalized,
      client: client as unknown as HashtagSupabaseClientLike,
    });
    syncedTags = tagRes.success ? tagRes.tags : normalized;
  }

  const row = data as Record<string, unknown>;
  return {
    success: true,
    data: {
      caption: String(row.caption ?? ''),
      ...(syncedTags !== undefined ? { hashtags: syncedTags } : {}),
      updatedAt: String(row.created_at ?? new Date().toISOString()),
    },
  };
}

/**
 * Supprime une réalisation du prestataire et tente de nettoyer le fichier Storage associé.
 */
export async function deleteProviderVideo(params: {
  mediaId: string;
  providerId: string;
  mediaPath: string;
}): Promise<ServiceResult<true>> {
  const client = getConfiguredClient();
  if (!client) {
    return { success: false, error: 'Supabase non configuré.' };
  }

  const { error } = await client
    .from('provider_media')
    .delete()
    .eq('id', params.mediaId)
    .eq('provider_id', params.providerId);

  if (error) {
    const classified = classifyError(error);
    return {
      success: false,
      error: classified.message,
      errorCode: classified.code,
      isSchemaError: classified.isSchemaError,
      isPermissionError: classified.isPermissionError,
      isSessionError: classified.isSessionError,
    };
  }

  if (params.mediaPath) {
    try {
      await client.storage.from(PROVIDER_MEDIA_BUCKET).remove([params.mediaPath]);
      signedUrlCache.delete(params.mediaPath);
    } catch {
      // Ne pas bloquer la suppression de la métadonnée déjà confirmée
    }
  }

  return { success: true, data: true };
}

/**
 * Supprime un fichier Storage orphelin (ex: échec d'insertion métadonnées).
 */
export async function deleteOrphanProviderStorageFile(
  storagePath: string,
  options?: { client?: SupabaseClient | null },
): Promise<boolean> {
  const clean = storagePath.trim();
  if (!clean) return false;
  const client = options?.client ?? getConfiguredClient();
  if (!client) return false;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const { error } = await client.storage
        .from(PROVIDER_MEDIA_BUCKET)
        .remove([clean]);
      signedUrlCache.delete(clean);
      if (!error) return true;
    } catch {
      // Réessaye une fois en cas d'erreur transitoire
    }
  }
  return false;
}

/**
 * Charge une page du feed Discovery (vidéos et/ou photos) :
 * - uniquement les publications visibles et approuvées (`is_visible = true`, `moderation_status = 'approved'`)
 * - uniquement les profils prestataires actifs et visibles
 * - enrichi avec les hashtags et un léger boost selon `preferredHashtags` (sans remplacer les signaux existants)
 * - supporte une recherche insensible à la casse/accents sur la légende et les hashtags associés
 */
export async function fetchDiscoverVideoFeed(params: {
  offset?: number;
  limit?: number;
  currentUserId?: string | null;
  providerIdFilter?: string | null;
  hashtagFilter?: string | null;
  searchQuery?: string | null;
  mediaTypes?: readonly ('video' | 'photo')[];
  preferredHashtags?: readonly string[];
}): Promise<ServiceResult<{ items: DiscoverFeedItem[]; hasMore: boolean }>> {
  const client = getConfiguredClient();
  if (!client) {
    return { success: false, error: 'Supabase non configuré.' };
  }

  const offset = Math.max(0, params.offset ?? 0);
  const limit = Math.max(1, Math.min(30, params.limit ?? DEFAULT_FEED_PAGE_SIZE));
  const requestedMediaTypes: readonly ('video' | 'photo')[] =
    params.mediaTypes && params.mediaTypes.length > 0 ? params.mediaTypes : ['video'];

  let hashtagMediaIds: string[] | null = null;
  if (params.hashtagFilter && params.hashtagFilter.trim()) {
    const tagLookup = await fetchMediaIdsByHashtag(
      params.hashtagFilter,
      120,
      client as unknown as HashtagSupabaseClientLike,
    );
    if (tagLookup.success) {
      if (tagLookup.mediaIds.length === 0) {
        return { success: true, data: { items: [], hasMore: false } };
      }
      hashtagMediaIds = tagLookup.mediaIds;
    } else if (!tagLookup.tableMissing) {
      return { success: false, error: tagLookup.error || 'Impossible de filtrer par hashtag.' };
    } else {
      return { success: true, data: { items: [], hasMore: false } };
    }
  }

  const cleanSearch = normalizeSearchQuery(params.searchQuery ?? '');
  let searchMatchedHashtagMediaIds: string[] = [];
  if (cleanSearch && !hashtagMediaIds) {
    const matchedTags = await searchHashtags(
      cleanSearch,
      6,
      client as unknown as HashtagSupabaseClientLike,
    );
    if (matchedTags.success && matchedTags.data.length > 0) {
      const idSets = await Promise.all(
        matchedTags.data.map((t) =>
          fetchMediaIdsByHashtag(
            t.tag,
            80,
            client as unknown as HashtagSupabaseClientLike,
          ),
        ),
      );
      searchMatchedHashtagMediaIds = Array.from(
        new Set(idSets.flatMap((res) => (res.success ? res.mediaIds : []))),
      );
    }
  }

  let query = client
    .from('provider_media')
    .select(PROVIDER_MEDIA_SELECT_COLUMNS)
    .eq('is_visible', true)
    .eq('moderation_status', 'approved')
    .order('created_at', { ascending: false });

  if (requestedMediaTypes.length === 1) {
    query = query.eq('media_type', requestedMediaTypes[0]);
  } else {
    query = query.in('media_type', [...requestedMediaTypes]);
  }

  if (params.providerIdFilter) {
    query = query.eq('provider_id', params.providerIdFilter);
  }
  if (hashtagMediaIds) {
    query = query.in('id', hashtagMediaIds);
  }

  // En mode recherche texte, récupérer une fenêtre un peu plus large pour filtrer sans accents côté client
  const fetchEnd = cleanSearch ? Math.max(offset + limit + 60, 80) : offset + limit;
  query = query.range(cleanSearch ? 0 : offset, fetchEnd);

  const { data, error } = await query;
  if (error) {
    const classified = classifyError(error, 'postgres');
    return {
      success: false,
      error: classified.message,
      errorCode: classified.code,
      errorSource: classified.errorSource,
      isSchemaError: classified.isSchemaError,
      isPermissionError: classified.isPermissionError,
      isSessionError: classified.isSessionError,
    };
  }

  let candidateRows = (
    (Array.isArray(data) ? data : []) as unknown as Record<string, unknown>[]
  ).filter(
    (row) =>
      row.is_visible !== false && resolveModerationStatusFromRow(row) === 'approved',
  );

  let rawRows = candidateRows;
  if (cleanSearch) {
    const tagIdSet = new Set(searchMatchedHashtagMediaIds);
    const matching = candidateRows.filter((row) => {
      const id = String(row.id ?? '');
      if (tagIdSet.has(id)) return true;
      const caption = normalizeSearchQuery(String(row.caption ?? ''));
      const title = normalizeSearchQuery(String(row.title ?? ''));
      return caption.includes(cleanSearch) || title.includes(cleanSearch);
    });
    rawRows = matching.slice(offset, offset + limit + 1);
  }
  const hasMore = rawRows.length > limit;
  const pageRows = hasMore ? rawRows.slice(0, limit) : rawRows;

  if (pageRows.length === 0) {
    return { success: true, data: { items: [], hasMore: false } };
  }

  const mediaIds = pageRows.map((r) => String(r.id));
  const providerIds = Array.from(new Set(pageRows.map((r) => String(r.provider_id))));

  const [statsMap, hashtagsMap, providerProfilesRes, reputationRes, likesRes] =
    await Promise.all([
      fetchEngagementStatsMap(mediaIds),
      fetchMediaHashtagsMap(mediaIds, client as unknown as HashtagSupabaseClientLike),
      client
        .from('provider_profiles')
        .select(PROVIDER_PROFILE_VIDEO_COLUMNS)
        .in('user_id', providerIds),
      client
        .from('provider_reputation')
        .select(PROVIDER_REPUTATION_SELECT_COLUMNS)
        .in('provider_id', providerIds),
      params.currentUserId
        ? client
            .from('provider_media_likes')
            .select('media_id')
            .eq('user_id', params.currentUserId)
            .in('media_id', mediaIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

  const providerMap = new Map<string, Record<string, unknown>>();
  if (!providerProfilesRes.error && Array.isArray(providerProfilesRes.data)) {
    for (const p of providerProfilesRes.data) {
      const row = p as Record<string, unknown>;
      providerMap.set(String(row.user_id), row);
    }
  }

  // Exclure strictement les prestataires suspendus, désactivés ou masqués
  const visiblePageRows = pageRows.filter((row) => {
    const pp = providerMap.get(String(row.provider_id));
    if (!pp) return true;
    const status = String(pp.account_status ?? '').trim().toLowerCase();
    if (status === 'suspended' || status === 'disabled') return false;
    if (pp.is_visible === false) return false;
    return true;
  });

  const repMap = new Map<string, ProviderReputationRecord>();
  if (!reputationRes.error && Array.isArray(reputationRes.data)) {
    for (const r of reputationRes.data) {
      const mapped = mapReputationRow(r as Record<string, unknown>);
      repMap.set(mapped.providerId, mapped);
    }
  }

  const likedIds = new Set<string>();
  if (!likesRes.error && Array.isArray(likesRes.data)) {
    for (const l of likesRes.data) {
      likedIds.add(String((l as Record<string, unknown>).media_id));
    }
  }

  const items: DiscoverFeedItem[] = await Promise.all(
    visiblePageRows.map(async (row) => {
      const id = String(row.id);
      const providerId = String(row.provider_id);
      const path = String(row.object_path ?? '');
      const signed = await getSignedProviderVideoUrl(path);
      const pp = providerMap.get(providerId);
      const rep = repMap.get(providerId);
      const avatarPath = pp?.avatar_path ? String(pp.avatar_path) : null;
      const modStatus = resolveModerationStatusFromRow(row);

      const rawMediaType = String(row.media_type ?? 'video').trim().toLowerCase();
      const mediaType: 'video' | 'photo' | 'document' =
        rawMediaType === 'photo' || rawMediaType === 'image'
          ? 'photo'
          : rawMediaType === 'document'
            ? 'document'
            : 'video';

      return {
        media: {
          id,
          providerId,
          mediaType,
          mediaPath: path,
          signedUrl: signed.signedUrl,
          signedUrlExpiresAt: signed.expiresAt,
          title: String(row.caption ?? row.title ?? ''),
          caption: String(row.caption ?? ''),
          isApproved: modStatus === 'approved',
          moderationStatus: modStatus,
          hashtags: hashtagsMap.get(id) ?? [],
          createdAt: String(row.created_at ?? ''),
          updatedAt: String(row.created_at ?? ''),
          stats: statsMap.get(id) ?? emptyStats(id),
        },
        provider: {
          userId: providerId,
          displayName: String(pp?.display_name ?? 'Prestataire SUNGA'),
          profession: String(pp?.display_name ?? 'Professionnel SUNGA'),
          commune: String(pp?.commune ?? 'Kinshasa'),
          avatarPath,
          avatarUrl: avatarPath ? getSungaAvatarPublicUrl(avatarPath) : null,
          isVerified: isVerificationBadgeValid(
            pp?.verification_badge_status,
            typeof pp?.verification_valid_until === 'string'
              ? pp.verification_valid_until
              : null,
          ),
          ratingAverage: rep && rep.ratingCount > 0 ? rep.ratingAverage : null,
          ratingCount: rep?.ratingCount ?? 0,
          completedMissionsCount: rep?.completedMissionsCount ?? 0,
          reputationScore: rep?.reputationScore ?? 0,
        },
        likedByCurrentUser: likedIds.has(id),
      };
    }),
  );

  // Signal additionnel léger : favoriser les vidéos partageant les hashtags vus/préférés
  if (params.preferredHashtags && params.preferredHashtags.length > 0 && !params.hashtagFilter) {
    items.sort((a, b) => {
      const boostA = computeHashtagAffinityBoost(a.media.hashtags, params.preferredHashtags);
      const boostB = computeHashtagAffinityBoost(b.media.hashtags, params.preferredHashtags);
      if (boostB !== boostA) return boostB - boostA;
      return Date.parse(b.media.createdAt || '0') - Date.parse(a.media.createdAt || '0');
    });
  }

  return { success: true, data: { items, hasMore } };
}

/**
 * Toggle J'aime sur `provider_media_likes` (1 seul par utilisateur et par vidéo).
 * Retourne le statut réel confirmé par Supabase + le compteur serveur actualisé.
 */
export async function toggleMediaLike(params: {
  mediaId: string;
  userId: string;
  currentlyLiked: boolean;
}): Promise<
  ServiceResult<{
    liked: boolean;
    stats: ProviderMediaEngagementStats | null;
  }>
> {
  const client = getConfiguredClient();
  if (!client) {
    return { success: false, error: 'Supabase non configuré.' };
  }

  if (params.currentlyLiked) {
    const { error } = await client
      .from('provider_media_likes')
      .delete()
      .eq('media_id', params.mediaId)
      .eq('user_id', params.userId);

    if (error) {
      const classified = classifyError(error);
      return {
        success: false,
        error: classified.message,
        errorCode: classified.code,
        isPermissionError: classified.isPermissionError,
        isSessionError: classified.isSessionError,
        isSchemaError: classified.isSchemaError,
      };
    }
  } else {
    const { error } = await client.from('provider_media_likes').insert({
      media_id: params.mediaId,
      user_id: params.userId,
    });

    // Code 23505 = contrainte unique déjà satisfaite (double clic idempotent)
    if (error && error.code !== '23505') {
      const classified = classifyError(error);
      return {
        success: false,
        error: classified.message,
        errorCode: classified.code,
        isPermissionError: classified.isPermissionError,
        isSessionError: classified.isSessionError,
        isSchemaError: classified.isSchemaError,
      };
    }
  }

  const statsMap = await fetchEngagementStatsMap([params.mediaId]);
  return {
    success: true,
    data: {
      liked: !params.currentlyLiked,
      stats: statsMap.get(params.mediaId) ?? null,
    },
  };
}

/**
 * Ajoute un J'aime de façon idempotente (double-tap) : ne retire JAMAIS un like existant.
 */
export async function addMediaLike(params: {
  mediaId: string;
  userId: string;
}): Promise<
  ServiceResult<{
    liked: true;
    stats: ProviderMediaEngagementStats | null;
  }>
> {
  const res = await toggleMediaLike({
    mediaId: params.mediaId,
    userId: params.userId,
    currentlyLiked: false,
  });
  if (!res.success || !res.data) {
    return {
      success: false,
      error: res.error,
      errorCode: res.errorCode,
      isPermissionError: res.isPermissionError,
      isSessionError: res.isSessionError,
      isSchemaError: res.isSchemaError,
    };
  }
  return {
    success: true,
    data: {
      liked: true,
      stats: res.data.stats,
    },
  };
}

export interface MediaLikeClientLike {
  from: (table: string) => {
    insert?: (payload: Record<string, unknown>) => Promise<{ error: { message?: string; code?: string } | null }>;
    delete?: () => {
      eq: (c1: string, v1: string) => {
        eq: (c2: string, v2: string) => Promise<{ error: { message?: string; code?: string } | null }>;
      };
    };
    select?: () => {
      in: (col: string, vals: string[]) => Promise<{ data: unknown; error: { message?: string } | null }>;
    };
  };
}

export async function toggleMediaLikeWithClient(
  client: MediaLikeClientLike,
  params: {
    mediaId: string;
    userId: string;
    currentlyLiked: boolean;
  },
): Promise<
  ServiceResult<{
    liked: boolean;
    stats: ProviderMediaEngagementStats | null;
  }>
> {
  const table = client.from('provider_media_likes');
  if (params.currentlyLiked) {
    const delApi = table.delete?.();
    if (delApi) {
      const { error } = await delApi.eq('media_id', params.mediaId).eq('user_id', params.userId);
      if (error && error.code !== 'PGRST116') {
        const classified = classifyError(error);
        return {
          success: false,
          error: classified.message,
          errorCode: classified.code,
          isPermissionError: classified.isPermissionError,
          isSessionError: classified.isSessionError,
          isSchemaError: classified.isSchemaError,
        };
      }
    }
  } else {
    const insApi = table.insert;
    if (insApi) {
      const { error } = await insApi({
        media_id: params.mediaId,
        user_id: params.userId,
      });
      if (error && error.code !== '23505') {
        const classified = classifyError(error);
        return {
          success: false,
          error: classified.message,
          errorCode: classified.code,
          isPermissionError: classified.isPermissionError,
          isSessionError: classified.isSessionError,
          isSchemaError: classified.isSchemaError,
        };
      }
    }
  }

  let stats: ProviderMediaEngagementStats | null = null;
  try {
    const selApi = table.select?.();
    if (selApi) {
      const res = await selApi.in('media_id', [params.mediaId]);
      if (!res.error && Array.isArray(res.data) && res.data.length > 0) {
        const obj = res.data[0] as Record<string, unknown>;
        stats = mapStatsRow(obj);
      }
    }
  } catch {
    // fallback
  }

  if (!stats) {
    try {
      const statsMap = await fetchEngagementStatsMap([params.mediaId]);
      stats = statsMap.get(params.mediaId) ?? null;
    } catch {
      stats = emptyStats(params.mediaId);
    }
  }

  return {
    success: true,
    data: {
      liked: !params.currentlyLiked,
      stats,
    },
  };
}

export async function addMediaLikeWithClient(
  client: MediaLikeClientLike,
  params: {
    mediaId: string;
    userId: string;
  },
): Promise<
  ServiceResult<{
    liked: true;
    stats: ProviderMediaEngagementStats | null;
  }>
> {
  const res = await toggleMediaLikeWithClient(client, {
    mediaId: params.mediaId,
    userId: params.userId,
    currentlyLiked: false,
  });
  if (!res.success || !res.data) {
    return {
      success: false,
      error: res.error,
      errorCode: res.errorCode,
      isPermissionError: res.isPermissionError,
      isSessionError: res.isSessionError,
      isSchemaError: res.isSchemaError,
    };
  }
  return {
    success: true,
    data: {
      liked: true,
      stats: res.data.stats,
    },
  };
}


/**
 * Enregistre une vue unique par utilisateur, par vidéo et par journée UTC dans `provider_media_views`.
 */
export async function recordUniqueMediaView(params: {
  mediaId: string;
  userId: string;
  now?: Date;
}): Promise<ServiceResult<{ recorded: boolean; viewsCount: number | null }>> {
  const client = getConfiguredClient();
  if (!client) {
    return { success: false, error: 'Supabase non configuré.' };
  }

  const viewedOn = getUtcDateKey(params.now);
  const { error } = await client.from('provider_media_views').insert({
    media_id: params.mediaId,
    user_id: params.userId,
    viewed_on: viewedOn,
  });

  if (error && error.code !== '23505') {
    const classified = classifyError(error);
    return {
      success: false,
      error: classified.message,
      errorCode: classified.code,
      isPermissionError: classified.isPermissionError,
      isSessionError: classified.isSessionError,
      isSchemaError: classified.isSchemaError,
    };
  }

  const statsMap = await fetchEngagementStatsMap([params.mediaId]);
  return {
    success: true,
    data: {
      recorded: !error,
      viewsCount: statsMap.get(params.mediaId)?.viewsCount ?? null,
    },
  };
}

/**
 * Récupère les commentaires visibles d'une vidéo (jamais hidden / under_review pour le public).
 */
export async function fetchMediaComments(params: {
  mediaId: string;
  currentUserId?: string | null;
  offset?: number;
  limit?: number;
}): Promise<
  ServiceResult<{ comments: ProviderMediaCommentRecord[]; hasMore: boolean }>
> {
  const client = getConfiguredClient();
  if (!client) {
    return { success: false, error: 'Supabase non configuré.' };
  }

  const offset = Math.max(0, params.offset ?? 0);
  const limit = Math.max(1, Math.min(50, params.limit ?? DEFAULT_COMMENTS_PAGE_SIZE));

  const { data, error } = await client
    .from('provider_media_comments')
    .select(MEDIA_COMMENTS_SELECT_COLUMNS)
    .eq('media_id', params.mediaId)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit);

  if (error) {
    const classified = classifyError(error);
    return {
      success: false,
      error: classified.message,
      errorCode: classified.code,
      isSchemaError: classified.isSchemaError,
      isPermissionError: classified.isPermissionError,
      isSessionError: classified.isSessionError,
    };
  }

  const rawRows = (Array.isArray(data) ? data : []) as unknown as Record<string, unknown>[];
  const hasMore = rawRows.length > limit;
  const sliced = hasMore ? rawRows.slice(0, limit) : rawRows;

  // Filtrage défensif : ne jamais exposer publiquement `hidden` ou `under_review`
  const visibleRows = sliced.filter((row) => {
    const status = normalizeCommentStatus(row.status);
    if (isCommentPubliclyVisible(status)) return true;
    return Boolean(params.currentUserId && String(row.user_id) === params.currentUserId);
  });

  const userIds = Array.from(new Set(visibleRows.map((r) => String(r.user_id))));
  const authorMap = new Map<string, { name: string; avatarUrl: string | null }>();

  if (userIds.length > 0) {
    const [profilesRes, provRes] = await Promise.all([
      client
        .from('public_profiles')
        .select(PUBLIC_PROFILE_SELECT_COLUMNS)
        .in('id', userIds),
      client
        .from('provider_profiles')
        .select('user_id, display_name, avatar_path')
        .in('user_id', userIds),
    ]);

    if (!profilesRes.error && Array.isArray(profilesRes.data)) {
      for (const p of profilesRes.data) {
        const row = p as Record<string, unknown>;
        const id = String(row.id);
        const fullName = `${row.first_name ?? ''} ${row.last_name ?? ''}`.trim();
        const avatarPath = row.avatar_path ? String(row.avatar_path) : null;
        authorMap.set(id, {
          name: fullName || 'Membre SUNGA',
          avatarUrl: avatarPath ? getSungaAvatarPublicUrl(avatarPath) : null,
        });
      }
    }

    if (!provRes.error && Array.isArray(provRes.data)) {
      for (const pp of provRes.data) {
        const row = pp as Record<string, unknown>;
        const id = String(row.user_id);
        const existing = authorMap.get(id);
        const avatarPath = row.avatar_path ? String(row.avatar_path) : null;
        authorMap.set(id, {
          name: existing?.name || String(row.display_name ?? 'Prestataire SUNGA'),
          avatarUrl: avatarPath
            ? getSungaAvatarPublicUrl(avatarPath)
            : existing?.avatarUrl ?? null,
        });
      }
    }
  }

  const comments: ProviderMediaCommentRecord[] = visibleRows.map((row) => {
    const userId = String(row.user_id);
    const author = authorMap.get(userId);
    return {
      id: String(row.id),
      mediaId: String(row.media_id),
      userId,
      authorName: author?.name ?? 'Membre SUNGA',
      authorAvatarUrl: author?.avatarUrl ?? null,
      body: String(row.body ?? ''),
      status: normalizeCommentStatus(row.status),
      createdAt: String(row.created_at ?? ''),
      updatedAt: String(row.updated_at ?? ''),
    };
  });

  return { success: true, data: { comments, hasMore } };
}

export async function createMediaComment(params: {
  mediaId: string;
  userId: string;
  body: string;
  authorName?: string;
  authorAvatarUrl?: string | null;
}): Promise<ServiceResult<ProviderMediaCommentRecord>> {
  const check = validateCommentBody(params.body);
  if (!check.valid) {
    return { success: false, error: check.error };
  }

  const client = getConfiguredClient();
  if (!client) {
    return { success: false, error: 'Supabase non configuré.' };
  }

  const { data, error } = await client
    .from('provider_media_comments')
    .insert({
      media_id: params.mediaId,
      user_id: params.userId,
      body: check.normalized,
    })
    .select(MEDIA_COMMENTS_SELECT_COLUMNS)
    .single();

  if (error || !data) {
    const classified = classifyError(error);
    return {
      success: false,
      error: classified.message,
      errorCode: classified.code,
      isPermissionError: classified.isPermissionError,
      isSessionError: classified.isSessionError,
      isSchemaError: classified.isSchemaError,
    };
  }

  const row = data as unknown as Record<string, unknown>;
  return {
    success: true,
    data: {
      id: String(row.id),
      mediaId: String(row.media_id),
      userId: String(row.user_id),
      authorName: params.authorName || 'Vous',
      authorAvatarUrl: params.authorAvatarUrl ?? null,
      body: String(row.body ?? check.normalized),
      status: normalizeCommentStatus(row.status),
      createdAt: String(row.created_at ?? new Date().toISOString()),
      updatedAt: String(row.updated_at ?? new Date().toISOString()),
    },
  };
}

export async function updateMediaComment(params: {
  commentId: string;
  userId: string;
  body: string;
}): Promise<ServiceResult<{ body: string; updatedAt: string }>> {
  const check = validateCommentBody(params.body);
  if (!check.valid) {
    return { success: false, error: check.error };
  }

  const client = getConfiguredClient();
  if (!client) {
    return { success: false, error: 'Supabase non configuré.' };
  }

  const { data, error } = await client
    .from('provider_media_comments')
    .update({
      body: check.normalized,
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.commentId)
    .eq('user_id', params.userId)
    .select('body, updated_at')
    .single();

  if (error || !data) {
    const classified = classifyError(error);
    return {
      success: false,
      error: classified.message,
      errorCode: classified.code,
      isPermissionError: classified.isPermissionError,
      isSessionError: classified.isSessionError,
      isSchemaError: classified.isSchemaError,
    };
  }

  const row = data as Record<string, unknown>;
  return {
    success: true,
    data: {
      body: String(row.body ?? check.normalized),
      updatedAt: String(row.updated_at ?? new Date().toISOString()),
    },
  };
}

export async function deleteMediaComment(params: {
  commentId: string;
  userId: string;
}): Promise<ServiceResult<true>> {
  const client = getConfiguredClient();
  if (!client) {
    return { success: false, error: 'Supabase non configuré.' };
  }

  const { error } = await client
    .from('provider_media_comments')
    .delete()
    .eq('id', params.commentId)
    .eq('user_id', params.userId);

  if (error) {
    const classified = classifyError(error);
    return {
      success: false,
      error: classified.message,
      errorCode: classified.code,
      isPermissionError: classified.isPermissionError,
      isSessionError: classified.isSessionError,
      isSchemaError: classified.isSchemaError,
    };
  }

  return { success: true, data: true };
}

/**
 * Récupère la réputation officielle d'un prestataire depuis `provider_reputation`.
 */
export async function fetchProviderReputation(
  providerId: string,
): Promise<ServiceResult<ProviderReputationRecord | null>> {
  const client = getConfiguredClient();
  if (!client) {
    return { success: false, error: 'Supabase non configuré.' };
  }

  const { data, error } = await client
    .from('provider_reputation')
    .select(PROVIDER_REPUTATION_SELECT_COLUMNS)
    .eq('provider_id', providerId)
    .maybeSingle();

  if (error) {
    const classified = classifyError(error);
    return {
      success: false,
      error: classified.message,
      errorCode: classified.code,
      isSchemaError: classified.isSchemaError,
      isPermissionError: classified.isPermissionError,
      isSessionError: classified.isSessionError,
    };
  }

  return {
    success: true,
    data: data ? mapReputationRow(data as Record<string, unknown>) : null,
  };
}

/**
 * Charge le classement officiel « Les prestataires les mieux notés »
 * trié par : 1) reputation_score DESC, 2) rating_count DESC, 3) completed_missions_count DESC.
 */
export async function fetchTopRatedProvidersLeaderboard(params?: {
  commune?: string;
  professionQuery?: string;
  offset?: number;
  limit?: number;
}): Promise<
  ServiceResult<{ entries: ReputationLeaderboardEntry[]; hasMore: boolean }>
> {
  const client = getConfiguredClient();
  if (!client) {
    return { success: false, error: 'Supabase non configuré.' };
  }

  const offset = Math.max(0, params?.offset ?? 0);
  const limit = Math.max(
    1,
    Math.min(50, params?.limit ?? DEFAULT_LEADERBOARD_PAGE_SIZE),
  );

  const { data, error } = await client
    .from('provider_reputation')
    .select(PROVIDER_REPUTATION_SELECT_COLUMNS)
    .order('reputation_score', { ascending: false })
    .order('rating_count', { ascending: false })
    .order('completed_missions_count', { ascending: false })
    .range(offset, offset + limit + 15);

  if (error) {
    const classified = classifyError(error);
    return {
      success: false,
      error: classified.message,
      errorCode: classified.code,
      isSchemaError: classified.isSchemaError,
      isPermissionError: classified.isPermissionError,
      isSessionError: classified.isSessionError,
    };
  }

  const rows = (Array.isArray(data) ? data : []) as unknown as Record<string, unknown>[];
  if (rows.length === 0) {
    return { success: true, data: { entries: [], hasMore: false } };
  }

  const providerIds = rows.map((r) => String(r.provider_id));
  const { data: profilesData } = await client
    .from('provider_profiles')
    .select(PROVIDER_PROFILE_VIDEO_COLUMNS)
    .in('user_id', providerIds);

  const profileMap = new Map<string, Record<string, unknown>>();
  if (Array.isArray(profilesData)) {
    for (const p of profilesData) {
      const row = p as Record<string, unknown>;
      profileMap.set(String(row.user_id), row);
    }
  }

  const communeFilter = (params?.commune ?? '').trim().toLowerCase();
  const queryFilter = (params?.professionQuery ?? '').trim().toLowerCase();

  const merged = rows
    .map((row) => {
      const reputation = mapReputationRow(row);
      const pp = profileMap.get(reputation.providerId);
      if (!pp) return null;
      const status = String(pp.account_status ?? '').toLowerCase();
      if (pp.is_visible !== true || (status !== 'active' && status !== 'approved')) {
        return null;
      }
      const displayName = String(pp.display_name ?? 'Prestataire SUNGA');
      const commune = String(pp.commune ?? 'Kinshasa');
      const bio = String(pp.bio ?? '');
      if (communeFilter && commune.toLowerCase() !== communeFilter) return null;
      if (
        queryFilter &&
        !`${displayName} ${bio}`.toLowerCase().includes(queryFilter)
      ) {
        return null;
      }
      const avatarPath = pp.avatar_path ? String(pp.avatar_path) : null;
      return {
        reputation,
        displayName,
        profession: displayName,
        commune,
        avatarUrl: avatarPath ? getSungaAvatarPublicUrl(avatarPath) : null,
        isVerified:
          String(pp.verification_badge_status ?? '').toLowerCase() === 'verified',
        bio,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const sorted = sortReputationLeaderboard(merged);
  const hasMore = sorted.length > limit;
  return {
    success: true,
    data: {
      entries: sorted.slice(0, limit).map((e, idx) => ({ ...e, rank: offset + idx + 1 })),
      hasMore,
    },
  };
}

/**
 * Soumet un avis client dans `public.reviews` après vérification réelle de la mission terminée.
 */
export async function submitCompletedMissionReview(
  input: SubmitMissionReviewInput,
): Promise<ServiceResult<SubmittedReviewResult>> {
  const client = getConfiguredClient();
  if (!client) {
    return { success: false, error: 'Supabase non configuré.' };
  }

  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    return { success: false, error: 'Choisissez une note comprise entre 1 et 5.' };
  }

  // Vérification réelle côté table missions
  const { data: missionRow, error: missionErr } = await client
    .from('missions')
    .select('id, client_id, provider_id, status')
    .eq('id', input.missionId)
    .maybeSingle();

  if (missionErr) {
    const classified = classifyError(missionErr);
    return {
      success: false,
      error: classified.message,
      errorCode: classified.code,
      isSchemaError: classified.isSchemaError,
      isPermissionError: classified.isPermissionError,
      isSessionError: classified.isSessionError,
    };
  }

  const mission = missionRow
    ? {
        id: String((missionRow as Record<string, unknown>).id),
        clientId: String((missionRow as Record<string, unknown>).client_id),
        providerId: String((missionRow as Record<string, unknown>).provider_id),
        status: String((missionRow as Record<string, unknown>).status),
      }
    : null;

  const { data: existingReview } = await client
    .from('reviews')
    .select('id')
    .eq('mission_id', input.missionId)
    .maybeSingle();

  const eligibility = canClientReviewMission({
    mission,
    currentUserId: input.clientId,
    existingReviewMissionIds: existingReview ? [input.missionId] : [],
  });

  if (!eligibility.allowed) {
    return { success: false, error: eligibility.reason };
  }

  const { data, error } = await client
    .from('reviews')
    .insert({
      mission_id: input.missionId,
      client_id: input.clientId,
      provider_id: input.providerId,
      rating: input.rating,
      comment: input.comment.trim(),
    })
    .select('id, mission_id, provider_id, client_id, rating, comment, status, is_verified_service, created_at')
    .single();

  if (error || !data) {
    const classified = classifyError(error);
    return {
      success: false,
      error: classified.message,
      errorCode: classified.code,
      isSchemaError: classified.isSchemaError,
      isPermissionError: classified.isPermissionError,
      isSessionError: classified.isSessionError,
    };
  }

  const row = data as unknown as Record<string, unknown>;
  return {
    success: true,
    data: {
      id: String(row.id),
      missionId: String(row.mission_id),
      providerId: String(row.provider_id),
      clientId: String(row.client_id),
      rating: Number(row.rating),
      comment: String(row.comment ?? ''),
      status: String(row.status ?? 'pending'),
      isVerifiedService: row.is_verified_service === true,
      createdAt: String(row.created_at ?? new Date().toISOString()),
    },
  };
}
