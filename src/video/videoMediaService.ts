import {
  getSupabaseAnonKey,
  getSupabaseClient,
  getSupabaseUrl,
  getSungaAvatarPublicUrl,
  isSupabaseConfigured,
} from '../services/supabaseClient';
import { PUBLIC_PROFILE_SELECT_COLUMNS } from '../services/providerService';
import {
  DiscoverFeedItem,
  ProviderMediaCommentRecord,
  ProviderMediaEngagementStats,
  ProviderMediaRecord,
  ProviderReputationRecord,
  ReputationLeaderboardEntry,
  ServiceResult,
  SubmitMissionReviewInput,
  SubmittedReviewResult,
  UploadProgressInfo,
} from './videoTypes';
import {
  buildProviderVideoStoragePath,
  canClientReviewMission,
  DEFAULT_COMMENTS_PAGE_SIZE,
  DEFAULT_FEED_PAGE_SIZE,
  DEFAULT_LEADERBOARD_PAGE_SIZE,
  getUtcDateKey,
  isCommentPubliclyVisible,
  normalizeCommentStatus,
  PROVIDER_MEDIA_BUCKET,
  resolveModerationStatusFromRow,
  sortReputationLeaderboard,
  validateCommentBody,
  validateProviderVideoFile,
  VIDEO_SIGNED_URL_REFRESH_BUFFER_MS,
  VIDEO_SIGNED_URL_TTL_SECONDS,
} from './videoValidation';

// Colonnes STRICTEMENT confirmées par l'audit du schéma SQL existant.
// Attention : public.profiles ne contient ni `email` ni `avatar_path`.
export const PROVIDER_MEDIA_SELECT_COLUMNS =
  'id, provider_id, media_type, media_url, title, caption, is_approved, created_at, updated_at';

export const ENGAGEMENT_STATS_SELECT_COLUMNS =
  'media_id, likes_count, comments_count, views_count, updated_at';

export const MEDIA_COMMENTS_SELECT_COLUMNS =
  'id, media_id, user_id, body, status, created_at, updated_at';

export const MEDIA_LIKES_SELECT_COLUMNS =
  'id, media_id, user_id, created_at';

export const PROVIDER_REPUTATION_SELECT_COLUMNS =
  'provider_id, rating_average, rating_count, completed_missions_count, reputation_score, updated_at';

export const PROVIDER_PROFILE_VIDEO_COLUMNS =
  'user_id, display_name, bio, commune, avatar_path, verification_badge_status, account_status, is_visible';

const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

export function clearVideoSignedUrlCache(): void {
  signedUrlCache.clear();
}

function classifyError(error: unknown): {
  message: string;
  code?: string;
  isSchemaError: boolean;
  isPermissionError: boolean;
  isSessionError: boolean;
} {
  const errObj =
    error && typeof error === 'object' ? (error as Record<string, unknown>) : null;
  const code = errObj ? String(errObj.code ?? errObj.statusCode ?? '') : '';
  const rawMessage = errObj
    ? String(errObj.message ?? '')
    : typeof error === 'string'
      ? error
      : 'Une erreur est survenue.';
  const lower = `${code} ${rawMessage}`.toLowerCase();

  const isSchemaError =
    code === '42703' ||
    code === 'PGRST204' ||
    code === '42P01' ||
    code === 'PGRST205' ||
    (lower.includes('does not exist') &&
      (lower.includes('column') || lower.includes('relation')));

  const isPermissionError =
    code === '42501' ||
    code === '403' ||
    lower.includes('row-level security') ||
    lower.includes('permission denied');

  const isSessionError =
    code === '401' ||
    code === 'PGRST301' ||
    lower.includes('jwt expired') ||
    lower.includes('invalid jwt');

  if (isSchemaError) {
    return {
      message: `Erreur de schéma Supabase (${code || 'SQL'}) : ${rawMessage}`,
      code,
      isSchemaError: true,
      isPermissionError: false,
      isSessionError: false,
    };
  }
  if (isPermissionError) {
    return {
      message: 'Accès refusé par les règles de sécurité Supabase.',
      code: code || '42501',
      isSchemaError: false,
      isPermissionError: true,
      isSessionError: false,
    };
  }
  if (isSessionError) {
    return {
      message: 'Votre session a expiré. Reconnectez-vous pour continuer.',
      code: code || '401',
      isSchemaError: false,
      isPermissionError: false,
      isSessionError: true,
    };
  }
  return {
    message: rawMessage || 'Opération impossible pour le moment.',
    code: code || undefined,
    isSchemaError: false,
    isPermissionError: false,
    isSessionError: false,
  };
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

/**
 * Téléverse une vidéo dans `sunga-provider-media` avec progression réelle (XHR)
 * et support d'annulation (AbortSignal).
 */
export async function uploadProviderVideoWithProgress(params: {
  providerId: string;
  file: File;
  onProgress?: (progress: UploadProgressInfo) => void;
  signal?: AbortSignal;
}): Promise<ServiceResult<{ storagePath: string }>> {
  const fileCheck = validateProviderVideoFile(params.file);
  if (!fileCheck.valid) {
    return {
      success: false,
      error: fileCheck.error,
      errorCode: fileCheck.errorKind,
    };
  }

  const client = getConfiguredClient();
  if (!client) {
    return {
      success: false,
      error: 'Configuration Supabase requise pour envoyer une vidéo.',
      errorCode: 'supabase_unconfigured',
    };
  }

  const { data: sessionData, error: sessionErr } = await client.auth.getSession();
  const session = sessionData?.session;
  if (sessionErr || !session?.access_token || !session.user) {
    return {
      success: false,
      error: 'Votre session a expiré. Reconnectez-vous avant de publier.',
      errorCode: '401',
      isSessionError: true,
    };
  }

  if (session.user.id !== params.providerId) {
    return {
      success: false,
      error: 'Vous ne pouvez publier que dans votre propre espace prestataire.',
      errorCode: '42501',
      isPermissionError: true,
    };
  }

  const storagePath = buildProviderVideoStoragePath(
    params.providerId,
    params.file.name,
  );
  const contentType =
    params.file.type && params.file.type.startsWith('video/')
      ? params.file.type
      : params.file.name.toLowerCase().endsWith('.webm')
        ? 'video/webm'
        : 'video/mp4';

  // Envoi XHR direct pour obtenir une progression réelle octet par octet sur Android 3G/4G
  const supabaseUrl = getSupabaseUrl();
  const supabaseAnonKey = getSupabaseAnonKey();
  if (typeof XMLHttpRequest !== 'undefined' && supabaseUrl && supabaseAnonKey) {
    const encodedPath = storagePath
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    const endpoint = `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/${PROVIDER_MEDIA_BUCKET}/${encodedPath}`;

    return new Promise<ServiceResult<{ storagePath: string }>>((resolve) => {
      const xhr = new XMLHttpRequest();
      let settled = false;

      const finish = (res: ServiceResult<{ storagePath: string }>) => {
        if (settled) return;
        settled = true;
        params.signal?.removeEventListener('abort', handleAbort);
        resolve(res);
      };

      const handleAbort = () => {
        xhr.abort();
        finish({
          success: false,
          error: 'Envoi annulé.',
          errorCode: 'aborted',
        });
      };

      if (params.signal?.aborted) {
        finish({
          success: false,
          error: 'Envoi annulé.',
          errorCode: 'aborted',
        });
        return;
      }

      params.signal?.addEventListener('abort', handleAbort);

      xhr.open('POST', endpoint, true);
      xhr.setRequestHeader('Authorization', `Bearer ${session.access_token}`);
      xhr.setRequestHeader('apikey', supabaseAnonKey);
      xhr.setRequestHeader('Content-Type', contentType);
      xhr.setRequestHeader('x-upsert', 'false');

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          params.onProgress?.({
            loadedBytes: event.loaded,
            totalBytes: event.total,
            percent: Math.min(99, Math.round((event.loaded / event.total) * 100)),
          });
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          params.onProgress?.({
            loadedBytes: params.file.size,
            totalBytes: params.file.size,
            percent: 100,
          });
          finish({ success: true, data: { storagePath } });
          return;
        }
        let errText = `Échec de l’envoi vidéo (HTTP ${xhr.status}).`;
        try {
          const parsed = JSON.parse(xhr.responseText) as { message?: string; error?: string };
          if (parsed.message || parsed.error) {
            errText = parsed.message || parsed.error || errText;
          }
        } catch {
          // conserver le message HTTP
        }
        const classified = classifyError({ code: String(xhr.status), message: errText });
        finish({
          success: false,
          error: classified.message,
          errorCode: classified.code,
          isPermissionError: classified.isPermissionError,
          isSessionError: classified.isSessionError,
          isSchemaError: classified.isSchemaError,
        });
      };

      xhr.onerror = () => {
        finish({
          success: false,
          error: 'Envoi interrompu. Vérifiez votre connexion Internet.',
          errorCode: 'network_error',
        });
      };

      xhr.onabort = () => {
        finish({
          success: false,
          error: 'Envoi annulé.',
          errorCode: 'aborted',
        });
      };

      xhr.send(params.file);
    });
  }

  // Fallback standard SDK si XHR indisponible
  const { error } = await client.storage
    .from(PROVIDER_MEDIA_BUCKET)
    .upload(storagePath, params.file, {
      contentType,
      upsert: false,
    });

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

  params.onProgress?.({
    loadedBytes: params.file.size,
    totalBytes: params.file.size,
    percent: 100,
  });

  return { success: true, data: { storagePath } };
}

/**
 * Enregistre les métadonnées vidéo dans `public.provider_media`.
 * Ne transmet JAMAIS `is_approved` : le trigger serveur impose `false` (en attente).
 */
export async function createProviderVideoRecord(params: {
  providerId: string;
  storagePath: string;
  caption: string;
  title?: string;
}): Promise<ServiceResult<ProviderMediaRecord>> {
  const client = getConfiguredClient();
  if (!client) {
    return { success: false, error: 'Supabase non configuré.' };
  }

  const trimmedCaption = params.caption.trim();
  const safeTitle = (params.title ?? trimmedCaption.slice(0, 80)).trim();

  const { data, error } = await client
    .from('provider_media')
    .insert({
      provider_id: params.providerId,
      media_type: 'video',
      media_url: params.storagePath,
      title: safeTitle,
      caption: trimmedCaption || null,
    })
    .select(PROVIDER_MEDIA_SELECT_COLUMNS)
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
  const signed = await getSignedProviderVideoUrl(String(row.media_url ?? ''));
  return {
    success: true,
    data: {
      id: String(row.id),
      providerId: String(row.provider_id),
      mediaType: 'video',
      mediaPath: String(row.media_url),
      signedUrl: signed.signedUrl,
      signedUrlExpiresAt: signed.expiresAt,
      title: String(row.title ?? ''),
      caption: String(row.caption ?? ''),
      isApproved: row.is_approved === true,
      moderationStatus: resolveModerationStatusFromRow(row),
      createdAt: String(row.created_at ?? new Date().toISOString()),
      updatedAt: String(row.updated_at ?? new Date().toISOString()),
      stats: emptyStats(String(row.id)),
    },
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
 * Récupère toutes les réalisations d'un prestataire (pour son espace MES RÉALISATIONS).
 */
export async function fetchProviderOwnVideos(
  providerId: string,
): Promise<ServiceResult<ProviderMediaRecord[]>> {
  const client = getConfiguredClient();
  if (!client) {
    return { success: false, error: 'Supabase non configuré.' };
  }

  const { data, error } = await client
    .from('provider_media')
    .select(PROVIDER_MEDIA_SELECT_COLUMNS)
    .eq('provider_id', providerId)
    .eq('media_type', 'video')
    .order('created_at', { ascending: false });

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
  const ids = rows.map((r) => String(r.id));
  const statsMap = await fetchEngagementStatsMap(ids);

  const items: ProviderMediaRecord[] = await Promise.all(
    rows.map(async (row) => {
      const id = String(row.id);
      const path = String(row.media_url ?? '');
      const signed = await getSignedProviderVideoUrl(path);
      return {
        id,
        providerId: String(row.provider_id ?? providerId),
        mediaType: 'video',
        mediaPath: path,
        signedUrl: signed.signedUrl,
        signedUrlExpiresAt: signed.expiresAt,
        title: String(row.title ?? ''),
        caption: String(row.caption ?? ''),
        isApproved: row.is_approved === true,
        moderationStatus: resolveModerationStatusFromRow(row),
        createdAt: String(row.created_at ?? ''),
        updatedAt: String(row.updated_at ?? ''),
        stats: statsMap.get(id) ?? emptyStats(id),
      };
    }),
  );

  return { success: true, data: items };
}

/**
 * Modifie uniquement la légende/titre d'une réalisation (jamais le statut de modération).
 */
export async function updateProviderVideoCaption(params: {
  mediaId: string;
  providerId: string;
  caption: string;
}): Promise<ServiceResult<{ caption: string; updatedAt: string }>> {
  const client = getConfiguredClient();
  if (!client) {
    return { success: false, error: 'Supabase non configuré.' };
  }

  const trimmed = params.caption.trim();
  const { data, error } = await client
    .from('provider_media')
    .update({
      caption: trimmed || null,
      title: trimmed.slice(0, 80),
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.mediaId)
    .eq('provider_id', params.providerId)
    .select('caption, updated_at')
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

  const row = data as Record<string, unknown>;
  return {
    success: true,
    data: {
      caption: String(row.caption ?? ''),
      updatedAt: String(row.updated_at ?? new Date().toISOString()),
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
 * Charge une page du feed vidéo vertical DÉCOUVRIR (uniquement les vidéos approuvées).
 */
export async function fetchDiscoverVideoFeed(params: {
  offset?: number;
  limit?: number;
  currentUserId?: string | null;
  providerIdFilter?: string | null;
}): Promise<ServiceResult<{ items: DiscoverFeedItem[]; hasMore: boolean }>> {
  const client = getConfiguredClient();
  if (!client) {
    return { success: false, error: 'Supabase non configuré.' };
  }

  const offset = Math.max(0, params.offset ?? 0);
  const limit = Math.max(1, Math.min(20, params.limit ?? DEFAULT_FEED_PAGE_SIZE));

  let query = client
    .from('provider_media')
    .select(PROVIDER_MEDIA_SELECT_COLUMNS)
    .eq('media_type', 'video')
    .eq('is_approved', true)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit);

  if (params.providerIdFilter) {
    query = query.eq('provider_id', params.providerIdFilter);
  }

  const { data, error } = await query;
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
  const pageRows = hasMore ? rawRows.slice(0, limit) : rawRows;

  if (pageRows.length === 0) {
    return { success: true, data: { items: [], hasMore: false } };
  }

  const mediaIds = pageRows.map((r) => String(r.id));
  const providerIds = Array.from(new Set(pageRows.map((r) => String(r.provider_id))));

  const [statsMap, providerProfilesRes, reputationRes, likesRes] =
    await Promise.all([
      fetchEngagementStatsMap(mediaIds),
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
    pageRows.map(async (row) => {
      const id = String(row.id);
      const providerId = String(row.provider_id);
      const path = String(row.media_url ?? '');
      const signed = await getSignedProviderVideoUrl(path);
      const pp = providerMap.get(providerId);
      const rep = repMap.get(providerId);
      const avatarPath = pp?.avatar_path ? String(pp.avatar_path) : null;

      return {
        media: {
          id,
          providerId,
          mediaType: 'video',
          mediaPath: path,
          signedUrl: signed.signedUrl,
          signedUrlExpiresAt: signed.expiresAt,
          title: String(row.title ?? ''),
          caption: String(row.caption ?? ''),
          isApproved: row.is_approved === true,
          moderationStatus: resolveModerationStatusFromRow(row),
          createdAt: String(row.created_at ?? ''),
          updatedAt: String(row.updated_at ?? ''),
          stats: statsMap.get(id) ?? emptyStats(id),
        },
        provider: {
          userId: providerId,
          displayName: String(pp?.display_name ?? 'Prestataire SUNGA'),
          profession: String(pp?.display_name ?? 'Professionnel SUNGA'),
          commune: String(pp?.commune ?? 'Kinshasa'),
          avatarPath,
          avatarUrl: avatarPath ? getSungaAvatarPublicUrl(avatarPath) : null,
          isVerified:
            String(pp?.verification_badge_status ?? '').toLowerCase() === 'verified',
          ratingAverage: rep && rep.ratingCount > 0 ? rep.ratingAverage : null,
          ratingCount: rep?.ratingCount ?? 0,
          completedMissionsCount: rep?.completedMissionsCount ?? 0,
          reputationScore: rep?.reputationScore ?? 0,
        },
        likedByCurrentUser: likedIds.has(id),
      };
    }),
  );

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
