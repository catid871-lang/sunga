import type { SupabaseClient } from '@supabase/supabase-js';
import {
  CATEGORIES_PUBLIC_SELECT_COLUMNS,
  PRIVATE_PROVIDER_MEDIA_BUCKET,
  PRIVATE_MEDIA_SIGNED_URL_TTL_SECONDS,
  PROVIDER_MEDIA_PUBLIC_SELECT_COLUMNS,
  PROVIDER_PROFILE_SEARCH_SELECT_COLUMNS,
  PROVIDER_SERVICES_PUBLIC_SELECT_COLUMNS,
  PUBLIC_PROFILE_SELECT_COLUMNS,
  REVIEWS_PUBLIC_SELECT_COLUMNS,
  SERVICE_AREAS_PUBLIC_SELECT_COLUMNS,
  formatProviderServicePrice,
  normalizeProviderServiceCurrency,
  parseNullableNumericPrice,
  isEligiblePublicProvider,
} from './providerService';
import {
  getActiveSupabaseSession,
  getSupabaseClient,
  getSungaAvatarPublicUrl,
  isSupabaseConfigured,
} from './supabaseClient';
import {
  AVATAR_BUCKET_NAME,
  buildSungaAvatarStoragePath,
  validateAvatarFileSpec,
} from '../utils/authValidation';
import {
  ENGAGEMENT_STATS_SELECT_COLUMNS,
  PROVIDER_REPUTATION_SELECT_COLUMNS,
  fetchEngagementStatsMap,
} from '../video/videoMediaService';
import type { MediaModerationStatus } from '../video/videoTypes';
import {
  ALLOWED_PROVIDER_PHOTO_EXTENSIONS,
  ALLOWED_PROVIDER_PHOTO_MIME_TYPES,
  MAX_PROVIDER_PHOTO_SIZE_BYTES,
  isValidSupabaseUuid,
  normalizePhotoMimeType,
  resolveModerationStatusFromRow,
} from '../video/videoValidation';

export interface ProviderProfileServiceItem {
  id: string;
  categoryId: string;
  categoryName: string;
  title: string;
  description: string;
  priceFrom: number | null;
  priceTo: number | null;
  currency: 'CDF' | 'USD';
  priceLabel: string;
  isActive: boolean;
  createdAt: string;
}

export interface ProviderProfileReviewItem {
  id: string;
  rating: number;
  comment: string;
  isVerifiedService: boolean;
  createdAt: string;
  dateLabel: string;
}

export interface ProviderPublicationItem {
  id: string;
  providerId: string;
  mediaType: 'photo' | 'video';
  objectPath: string;
  signedUrl: string | null;
  isUnavailable: boolean;
  caption: string;
  sortOrder: number;
  isVisible: boolean;
  moderationStatus: MediaModerationStatus;
  createdAt: string;
  likesCount: number;
  commentsCount: number;
  viewsCount: number;
  likedByViewer: boolean;
}

export interface ProviderSubscriptionState {
  status: 'ready' | 'migration_pending' | 'unconfigured' | 'error';
  followerCount: number | null;
  isFollowing: boolean;
  errorMessage?: string;
}

export interface ProviderCoverState {
  objectPath: string | null;
  signedUrl: string | null;
  isSchemaReady: boolean;
  isUnavailable: boolean;
  migrationNotice?: string;
}

export interface ProviderNoteSummary {
  hasRating: boolean;
  average: number | null;
  count: number;
}

export interface ProviderProfileViewData {
  providerId: string;
  isOwner: boolean;
  isPubliclyAccessible: boolean;
  accountStatus: string;
  isVisible: boolean;
  displayName: string;
  initials: string;
  specialty: string | null;
  commune: string | null;
  neighborhood: string | null;
  locationLabel: string | null;
  bio: string | null;
  isVerified: boolean;
  verificationBadgeStatus: string;
  avatarPath: string | null;
  avatarUrl: string | null;
  cover: ProviderCoverState;
  yearsExperience: number | null;
  yearsExperienceLabel: string | null;
  createdAt: string | null;
  seniorityLabel: string | null;
  minPrice: number | null;
  maxPrice: number | null;
  currency: 'CDF' | 'USD';
  serviceAreas: string[];
  services: ProviderProfileServiceItem[];
  publications: ProviderPublicationItem[];
  reviews: ProviderProfileReviewItem[];
  totalLikesCount: number;
  noteSummary: ProviderNoteSummary;
  subscription: ProviderSubscriptionState;
  warnings: string[];
}

export type ProviderProfileLoadOutcome =
  | { status: 'loaded'; data: ProviderProfileViewData }
  | { status: 'not_found'; message: string }
  | { status: 'private'; message: string }
  | { status: 'unconfigured'; message: string }
  | { status: 'error'; message: string };

export interface ProviderProfileQueryClient {
  from: (table: string) => unknown;
  rpc?: (
    fn: string,
    args?: Record<string, unknown>,
  ) => Promise<{
    data: unknown;
    error: { message?: string; code?: string; statusCode?: number | string } | null;
  }>;
  storage?: {
    from: (bucket: string) => {
      createSignedUrl: (
        path: string,
        expiresIn: number,
      ) => Promise<{
        data: { signedUrl?: string | null } | null;
        error: { message?: string; code?: string } | null;
      }>;
      upload?: (
        path: string,
        fileBody: Blob | File,
        options?: { contentType?: string; upsert?: boolean },
      ) => Promise<{
        data: { path?: string } | null;
        error: { message?: string; statusCode?: string | number } | null;
      }>;
      remove?: (paths: string[]) => Promise<{ error: { message?: string } | null }>;
    };
  };
}

const FR_MONTH_SHORT = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

export function isSchemaColumnOrTableMissingError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const errObj = error as Record<string, unknown>;
  const code = String(errObj.code ?? errObj.statusCode ?? '').trim().toUpperCase();
  const message = String(errObj.message ?? '').toLowerCase();
  return (
    code === '42703' ||
    code === '42P01' ||
    code === '42883' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    code === 'PGRST202' ||
    (message.includes('does not exist') &&
      (message.includes('column') ||
        message.includes('relation') ||
        message.includes('function'))) ||
    message.includes('could not find the') ||
    message.includes('schema cache')
  );
}

export function isPermissionOrRlsError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const errObj = error as Record<string, unknown>;
  const code = String(errObj.code ?? errObj.statusCode ?? '').trim().toUpperCase();
  const message = String(errObj.message ?? '').toLowerCase();
  return (
    code === '42501' ||
    code === '403' ||
    message.includes('row-level security') ||
    message.includes('permission denied') ||
    message.includes('insufficient_privilege')
  );
}

/**
 * Calcule l'ancienneté sur SUNGA exclusivement à partir de `provider_profiles.created_at`.
 * Jamais confondue avec `years_experience`.
 * - Si < 1 an : retourne une date d'inscription lisible (`Membre depuis déc. 2026`), jamais `0 an`.
 * - Si >= 1 an : retourne `Membre depuis 1 an` / `Membre depuis X ans`.
 */
export function formatProviderSeniority(
  createdAtIso: string | null | undefined,
  now: Date = new Date(),
): string | null {
  if (!createdAtIso || typeof createdAtIso !== 'string') return null;
  const parsed = new Date(createdAtIso);
  if (Number.isNaN(parsed.getTime())) return null;

  const diffMs = Math.max(0, now.getTime() - parsed.getTime());
  const approxYears = Math.floor(diffMs / (365.25 * 24 * 60 * 60 * 1000));

  if (approxYears >= 1) {
    return approxYears === 1
      ? 'Membre depuis 1 an'
      : `Membre depuis ${approxYears} ans`;
  }

  const monthIdx = parsed.getUTCMonth();
  const monthLabel = FR_MONTH_SHORT[monthIdx] ?? '';
  const year = parsed.getUTCFullYear();
  if (!monthLabel || !Number.isFinite(year)) return null;
  return `Membre depuis ${monthLabel} ${year}`;
}

/**
 * Formate uniquement les années d'expérience métier (`provider_profiles.years_experience`).
 * Retourne `null` si non renseigné (`null` / `undefined`), sans jamais inventer de chiffre.
 */
export function formatExperienceYears(rawYears: unknown): string | null {
  if (rawYears === null || rawYears === undefined || rawYears === '') return null;
  const num = typeof rawYears === 'number' ? rawYears : Number(rawYears);
  if (!Number.isFinite(num) || num < 0) return null;
  const whole = Math.floor(num);
  if (whole === 0) return 'Moins d’1 an d’expérience';
  if (whole === 1) return '1 an d’expérience';
  return `${whole} ans d’expérience`;
}

export function buildProviderInitials(displayName: string): string {
  const parts = displayName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'SU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

/**
 * Somme des J'aime dédupliquée par `media.id` pour éviter tout double comptage.
 */
export function computeUniqueTotalLikes(
  publications: readonly Pick<ProviderPublicationItem, 'id' | 'likesCount'>[],
): number {
  const seenIds = new Set<string>();
  let total = 0;
  for (const item of publications) {
    if (!item.id || seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    if (Number.isFinite(item.likesCount) && item.likesCount > 0) {
      total += Math.floor(item.likesCount);
    }
  }
  return total;
}

/**
 * Filtre strict des publications :
 * - Visiteur : uniquement `is_visible === true` ET `moderationStatus === 'approved'`.
 * - Propriétaire : toutes ses réalisations réelles (y compris en attente / refusées).
 */
export function filterPublicationsForViewer<
  T extends { isVisible: boolean; moderationStatus: MediaModerationStatus },
>(items: readonly T[], isOwner: boolean): T[] {
  if (isOwner) return [...items];
  return items.filter(
    (item) => item.isVisible === true && item.moderationStatus === 'approved',
  );
}

/**
 * Résout de manière cohérente la note affichée dans les statistiques & l'onglet Avis.
 * Source prioritaire : `provider_reputation` quand `rating_count > 0`, sinon moyenne calculée sur les `reviews` publiées.
 * Ne renvoie jamais une fausse note (ex: `4.8`) lorsqu'aucun avis n'existe.
 */
export function resolveProviderNoteSummary(
  reputationRow: Record<string, unknown> | null | undefined,
  publishedReviews: readonly Pick<ProviderProfileReviewItem, 'rating'>[],
): ProviderNoteSummary {
  const repCountRaw = reputationRow ? Number(reputationRow.rating_count ?? 0) : 0;
  const repAvgRaw = reputationRow ? Number(reputationRow.rating_average ?? 0) : 0;
  if (
    Number.isFinite(repCountRaw) &&
    repCountRaw > 0 &&
    Number.isFinite(repAvgRaw) &&
    repAvgRaw > 0
  ) {
    return {
      hasRating: true,
      average: Math.round(repAvgRaw * 10) / 10,
      count: Math.floor(repCountRaw),
    };
  }

  const validReviews = publishedReviews.filter(
    (r) => Number.isFinite(r.rating) && r.rating >= 1 && r.rating <= 5,
  );
  if (validReviews.length > 0) {
    const sum = validReviews.reduce((acc, r) => acc + r.rating, 0);
    return {
      hasRating: true,
      average: Math.round((sum / validReviews.length) * 10) / 10,
      count: validReviews.length,
    };
  }

  return {
    hasRating: false,
    average: null,
    count: 0,
  };
}

export function formatReviewDateLabel(createdAtIso: string): string {
  if (!createdAtIso) return '';
  const d = new Date(createdAtIso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

async function signPrivateMediaPath(
  client: ProviderProfileQueryClient,
  rawPath: unknown,
): Promise<{ signedUrl: string | null; isUnavailable: boolean }> {
  const clean = typeof rawPath === 'string' ? rawPath.trim() : '';
  if (!clean) {
    return { signedUrl: null, isUnavailable: true };
  }
  const bucketApi = client.storage?.from(PRIVATE_PROVIDER_MEDIA_BUCKET);
  if (!bucketApi || typeof bucketApi.createSignedUrl !== 'function') {
    return { signedUrl: null, isUnavailable: true };
  }
  try {
    const { data, error } = await bucketApi.createSignedUrl(
      clean,
      PRIVATE_MEDIA_SIGNED_URL_TTL_SECONDS,
    );
    const url = typeof data?.signedUrl === 'string' ? data.signedUrl.trim() : '';
    if (error || !url) {
      return { signedUrl: null, isUnavailable: true };
    }
    return { signedUrl: url, isUnavailable: false };
  } catch {
    return { signedUrl: null, isUnavailable: true };
  }
}

async function probeProviderCover(
  client: ProviderProfileQueryClient,
  providerId: string,
): Promise<ProviderCoverState> {
  try {
    const res = await (client
      .from('provider_profiles') as {
      select: (cols: string) => {
        eq: (col: string, val: string) => {
          maybeSingle: () => Promise<{
            data: unknown;
            error: { message?: string; code?: string } | null;
          }>;
        };
      };
    })
      .select('cover_image_path')
      .eq('user_id', providerId)
      .maybeSingle();

    if (res.error) {
      if (isSchemaColumnOrTableMissingError(res.error)) {
        return {
          objectPath: null,
          signedUrl: null,
          isSchemaReady: false,
          isUnavailable: false,
          migrationNotice:
            'Bannière de couverture prête après application de la migration SQL locale (`cover_image_path`).',
        };
      }
      return {
        objectPath: null,
        signedUrl: null,
        isSchemaReady: true,
        isUnavailable: false,
      };
    }

    const row = (res.data ?? null) as Record<string, unknown> | null;
    const rawPath =
      row && typeof row.cover_image_path === 'string'
        ? row.cover_image_path.trim()
        : '';
    if (!rawPath) {
      return {
        objectPath: null,
        signedUrl: null,
        isSchemaReady: true,
        isUnavailable: false,
      };
    }

    const signed = await signPrivateMediaPath(client, rawPath);
    return {
      objectPath: rawPath,
      signedUrl: signed.signedUrl,
      isSchemaReady: true,
      isUnavailable: signed.isUnavailable,
    };
  } catch {
    return {
      objectPath: null,
      signedUrl: null,
      isSchemaReady: false,
      isUnavailable: false,
    };
  }
}

async function fetchProviderSubscriptionState(
  client: ProviderProfileQueryClient,
  providerId: string,
  viewerUserId: string | null,
): Promise<ProviderSubscriptionState> {
  if (typeof client.rpc === 'function') {
    try {
      const rpcRes = await client.rpc('get_provider_subscription_summary', {
        p_provider_id: providerId,
      });
      if (!rpcRes.error && rpcRes.data) {
        const raw = Array.isArray(rpcRes.data) ? rpcRes.data[0] : rpcRes.data;
        if (raw && typeof raw === 'object') {
          const obj = raw as Record<string, unknown>;
          const count = Number(obj.follower_count ?? 0);
          return {
            status: 'ready',
            followerCount: Number.isFinite(count) && count >= 0 ? Math.floor(count) : 0,
            isFollowing: Boolean(obj.is_following),
          };
        }
      }
      if (rpcRes.error && !isSchemaColumnOrTableMissingError(rpcRes.error)) {
        return {
          status: 'error',
          followerCount: null,
          isFollowing: false,
          errorMessage: rpcRes.error.message,
        };
      }
    } catch {
      // Fallback below
    }
  }

  try {
    const subQuery = client.from('provider_subscriptions') as {
      select: (
        cols: string,
        opts?: { count?: 'exact'; head?: boolean },
      ) => {
        eq: (
          col: string,
          val: string,
        ) => Promise<{
          count?: number | null;
          data: unknown;
          error: { message?: string; code?: string } | null;
        }> & {
          eq?: (
            col2: string,
            val2: string,
          ) => {
            maybeSingle: () => Promise<{
              data: unknown;
              error: { message?: string; code?: string } | null;
            }>;
          };
        };
      };
    };

    const countRes = await subQuery
      .select('id', { count: 'exact', head: true })
      .eq('provider_id', providerId);

    if (countRes.error) {
      if (isSchemaColumnOrTableMissingError(countRes.error)) {
        return {
          status: 'migration_pending',
          followerCount: null,
          isFollowing: false,
        };
      }
      return {
        status: 'error',
        followerCount: null,
        isFollowing: false,
        errorMessage: countRes.error.message,
      };
    }

    let isFollowing = false;
    if (viewerUserId && isValidSupabaseUuid(viewerUserId) && viewerUserId !== providerId) {
      const ownChain = (client.from('provider_subscriptions') as {
        select: (cols: string) => {
          eq: (
            c1: string,
            v1: string,
          ) => {
            eq: (
              c2: string,
              v2: string,
            ) => {
              maybeSingle: () => Promise<{
                data: unknown;
                error: { message?: string; code?: string } | null;
              }>;
            };
          };
        };
      })
        .select('id')
        .eq('provider_id', providerId)
        .eq('subscriber_id', viewerUserId);
      const ownRes = await ownChain.maybeSingle();
      if (!ownRes.error && ownRes.data) {
        isFollowing = true;
      }
    }

    const total =
      typeof countRes.count === 'number' && Number.isFinite(countRes.count)
        ? Math.max(0, Math.floor(countRes.count))
        : 0;

    return {
      status: 'ready',
      followerCount: total,
      isFollowing,
    };
  } catch {
    return {
      status: 'migration_pending',
      followerCount: null,
      isFollowing: false,
    };
  }
}

export async function fetchProviderSubscriptionSummaryWithClient(
  client: ProviderProfileQueryClient,
  providerId: string,
  viewerUserId: string | null = null,
): Promise<ProviderSubscriptionState> {
  if (!isValidSupabaseUuid(providerId)) {
    return {
      status: 'error',
      followerCount: null,
      isFollowing: false,
      errorMessage: 'Identifiant prestataire invalide.',
    };
  }
  return fetchProviderSubscriptionState(client, providerId.trim(), viewerUserId);
}

export async function fetchFullProviderProfileWithClient(
  client: ProviderProfileQueryClient,
  params: {
    providerId: string;
    viewerUserId?: string | null;
    isOwner?: boolean;
  },
): Promise<ProviderProfileLoadOutcome> {
  const cleanId = params.providerId.trim();
  if (!cleanId || !isValidSupabaseUuid(cleanId)) {
    return {
      status: 'not_found',
      message: 'Profil prestataire introuvable ou identifiant non valide.',
    };
  }

  const viewerUserId = params.viewerUserId?.trim() || null;
  const isOwner = Boolean(
    params.isOwner || (viewerUserId && viewerUserId === cleanId),
  );
  const warnings: string[] = [];

  try {
    const ppClient = client.from('provider_profiles') as {
      select: (cols: string) => {
        eq: (col: string, val: string) => {
          maybeSingle: () => Promise<{
            data: unknown;
            error: { message?: string; code?: string } | null;
          }>;
        };
      };
    };

    const pubClient = client.from('public_profiles') as {
      select: (cols: string) => {
        eq: (col: string, val: string) => {
          maybeSingle: () => Promise<{
            data: unknown;
            error: { message?: string; code?: string } | null;
          }>;
        };
      };
    };

    const svcClient = client.from('provider_services') as {
      select: (cols: string) => {
        eq: (col: string, val: string) => {
          order: (
            col: string,
            opts: { ascending: boolean },
          ) => Promise<{ data: unknown; error: { message?: string } | null }>;
        };
      };
    };

    const areaClient = client.from('service_areas') as {
      select: (cols: string) => {
        eq: (col: string, val: string) => Promise<{
          data: unknown;
          error: { message?: string } | null;
        }>;
      };
    };

    const repClient = client.from('provider_reputation') as {
      select: (cols: string) => {
        eq: (col: string, val: string) => {
          maybeSingle: () => Promise<{
            data: unknown;
            error: { message?: string } | null;
          }>;
        };
      };
    };

    const revClient = client.from('reviews') as {
      select: (cols: string) => {
        eq: (col: string, val: string) => {
          eq: (col2: string, val2: string) => {
            order: (
              col: string,
              opts: { ascending: boolean },
            ) => Promise<{ data: unknown; error: { message?: string } | null }>;
          };
        };
      };
    };

    const catClient = client.from('categories') as {
      select: (cols: string) => {
        eq: (col: string, val: boolean) => Promise<{
          data: unknown;
          error: { message?: string } | null;
        }>;
      };
    };

    const mediaQueryBase = (client.from('provider_media') as {
      select: (cols: string) => {
        eq: (col: string, val: string) => {
          order: (
            col: string,
            opts: { ascending: boolean },
          ) => {
            order: (
              col2: string,
              opts2: { ascending: boolean },
            ) => Promise<{ data: unknown; error: { message?: string } | null }>;
          };
          eq: (
            col2: string,
            val2: boolean,
          ) => {
            eq: (
              col3: string,
              val3: string,
            ) => {
              order: (
                col: string,
                opts: { ascending: boolean },
              ) => {
                order: (
                  col2: string,
                  opts2: { ascending: boolean },
                ) => Promise<{ data: unknown; error: { message?: string } | null }>;
              };
            };
          };
        };
      };
    })
      .select(PROVIDER_MEDIA_PUBLIC_SELECT_COLUMNS)
      .eq('provider_id', cleanId);

    const mediaPromise = isOwner
      ? mediaQueryBase
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: false })
      : mediaQueryBase
          .eq('is_visible', true)
          .eq('moderation_status', 'approved')
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: false });

    const [
      ppRes,
      pubRes,
      servicesRes,
      areasRes,
      repRes,
      revRes,
      catRes,
      mediaRes,
      coverState,
      subscriptionState,
    ] = await Promise.all([
      ppClient
        .select(PROVIDER_PROFILE_SEARCH_SELECT_COLUMNS)
        .eq('user_id', cleanId)
        .maybeSingle(),
      pubClient
        .select(PUBLIC_PROFILE_SELECT_COLUMNS)
        .eq('id', cleanId)
        .maybeSingle(),
      svcClient
        .select(PROVIDER_SERVICES_PUBLIC_SELECT_COLUMNS)
        .eq('provider_id', cleanId)
        .order('created_at', { ascending: false }),
      areaClient
        .select(SERVICE_AREAS_PUBLIC_SELECT_COLUMNS)
        .eq('provider_id', cleanId),
      repClient
        .select(PROVIDER_REPUTATION_SELECT_COLUMNS)
        .eq('provider_id', cleanId)
        .maybeSingle(),
      revClient
        .select(REVIEWS_PUBLIC_SELECT_COLUMNS)
        .eq('provider_id', cleanId)
        .eq('status', 'published')
        .order('created_at', { ascending: false }),
      catClient
        .select(CATEGORIES_PUBLIC_SELECT_COLUMNS)
        .eq('is_active', true),
      mediaPromise,
      probeProviderCover(client, cleanId),
      fetchProviderSubscriptionState(client, cleanId, viewerUserId),
    ]);

    if (ppRes.error) {
      return {
        status: 'error',
        message: ppRes.error.message || 'Impossible de charger le profil prestataire.',
      };
    }

    if (!ppRes.data) {
      return {
        status: 'not_found',
        message: 'Profil prestataire introuvable sur SUNGA.',
      };
    }

    const row = ppRes.data as Record<string, unknown>;
    const pubObj = (pubRes.data ?? null) as Record<string, unknown> | null;
    const isPubliclyAccessible = isEligiblePublicProvider(row);

    if (!isOwner && !isPubliclyAccessible) {
      return {
        status: 'private',
        message: 'Ce profil prestataire est privé ou en cours de validation.',
      };
    }

    if (
      pubObj &&
      pubObj.account_type !== undefined &&
      String(pubObj.account_type).toLowerCase() !== 'provider'
    ) {
      return {
        status: 'private',
        message: 'Ce compte n’est pas un profil prestataire.',
      };
    }

    const catById = new Map<string, string>();
    if (!catRes.error && Array.isArray(catRes.data)) {
      for (const c of catRes.data) {
        const obj = c as Record<string, unknown>;
        const id = String(obj.id ?? '').trim();
        const name = String(obj.name ?? '').trim();
        if (id && name) catById.set(id, name);
      }
    }

    const rawServices = Array.isArray(servicesRes.data)
      ? (servicesRes.data as Record<string, unknown>[])
      : [];
    const services: ProviderProfileServiceItem[] = rawServices
      .filter((s) => isOwner || s.is_active !== false)
      .map((s) => {
        const catId = String(s.category_id ?? '').trim();
        const priceFrom = parseNullableNumericPrice(s.price_from);
        const priceTo = parseNullableNumericPrice(s.price_to);
        const currency = normalizeProviderServiceCurrency(s.currency);
        return {
          id: String(s.id ?? ''),
          categoryId: catId,
          categoryName: catById.get(catId) ?? 'Prestation',
          title: String(s.title ?? '').trim(),
          description: String(s.description ?? '').trim(),
          priceFrom,
          priceTo,
          currency,
          priceLabel: formatProviderServicePrice(priceFrom, priceTo, currency),
          isActive: s.is_active !== false,
          createdAt: String(s.created_at ?? ''),
        };
      });

    const firstCategoryName =
      services.find((s) => s.isActive && s.categoryName)?.categoryName ??
      services.find((s) => s.categoryName)?.categoryName ??
      null;
    const firstServiceTitle =
      services.find((s) => s.isActive && s.title)?.title ??
      services.find((s) => s.title)?.title ??
      null;
    const specialty = firstCategoryName || firstServiceTitle || null;

    const rawAreas = Array.isArray(areasRes.data)
      ? (areasRes.data as Record<string, unknown>[])
      : [];
    const serviceAreas = Array.from(
      new Set(
        rawAreas
          .map((a) => String(a.commune ?? '').trim())
          .filter(Boolean),
      ),
    );

    const reviews: ProviderProfileReviewItem[] = Array.isArray(revRes.data)
      ? (revRes.data as Record<string, unknown>[]).map((r) => ({
          id: String(r.id ?? ''),
          rating: Number(r.rating ?? 0),
          comment: String(r.comment ?? '').trim(),
          isVerifiedService: Boolean(r.is_verified_service),
          createdAt: String(r.created_at ?? ''),
          dateLabel: formatReviewDateLabel(String(r.created_at ?? '')),
        }))
      : [];

    const rawMediaRows = !mediaRes.error && Array.isArray(mediaRes.data)
      ? (mediaRes.data as Record<string, unknown>[])
      : [];

    const normalizedMedia = rawMediaRows.map((m) => {
      const moderationStatus = resolveModerationStatusFromRow(m);
      const rawType = String(m.media_type ?? '').trim().toLowerCase();
      const mediaType: 'photo' | 'video' =
        rawType === 'photo' ? 'photo' : 'video';
      return {
        id: String(m.id ?? ''),
        providerId: String(m.provider_id ?? cleanId),
        mediaType,
        objectPath: String(m.object_path ?? '').trim(),
        caption: String(m.caption ?? '').trim(),
        sortOrder: Number.isFinite(Number(m.sort_order)) ? Number(m.sort_order) : 0,
        isVisible: m.is_visible === true,
        moderationStatus,
        createdAt: String(m.created_at ?? ''),
      };
    });

    const visibleForViewer = filterPublicationsForViewer(normalizedMedia, isOwner);
    const mediaIds = Array.from(
      new Set(visibleForViewer.map((m) => m.id).filter(Boolean)),
    );

    let statsMap = new Map<
      string,
      { likesCount: number; commentsCount: number; viewsCount: number }
    >();
    const likedIds = new Set<string>();

    if (mediaIds.length > 0) {
      let statsData: unknown = null;
      let likesData: unknown = null;

      try {
        const statsRes = await (
          client.from('provider_media_engagement_stats') as {
            select: (cols: string) => {
              in: (col: string, vals: string[]) => Promise<{
                data: unknown;
                error: { message?: string } | null;
              }>;
            };
          }
        )
          .select(ENGAGEMENT_STATS_SELECT_COLUMNS)
          .in('media_id', mediaIds);
        if (!statsRes.error) {
          statsData = statsRes.data;
        }
      } catch {
        // Fallback below
      }

      try {
        if (viewerUserId && isValidSupabaseUuid(viewerUserId)) {
          const likesRes = await (
            client.from('provider_media_likes') as {
              select: (cols: string) => {
                eq: (col: string, val: string) => {
                  in: (col2: string, vals: string[]) => Promise<{
                    data: unknown;
                    error: { message?: string } | null;
                  }>;
                };
              };
            }
          )
            .select('media_id')
            .eq('user_id', viewerUserId)
            .in('media_id', mediaIds);
          if (!likesRes.error) {
            likesData = likesRes.data;
          }
        }
      } catch {
        // ignore
      }

      if (statsData && Array.isArray(statsData)) {
        for (const s of statsData) {
          const obj = s as Record<string, unknown>;
          const mediaId = String(obj.media_id ?? '').trim();
          if (!mediaId) continue;
          statsMap.set(mediaId, {
            likesCount: Math.max(0, Number(obj.likes_count ?? 0) || 0),
            commentsCount: Math.max(0, Number(obj.comments_count ?? 0) || 0),
            viewsCount: Math.max(0, Number(obj.views_count ?? 0) || 0),
          });
        }
      } else if (isSupabaseConfigured()) {
        try {
          const fallbackStats = await fetchEngagementStatsMap(mediaIds);
          statsMap = fallbackStats;
        } catch {
          // ignore
        }
      }

      if (likesData && Array.isArray(likesData)) {
        for (const l of likesData) {
          const obj = l as Record<string, unknown>;
          const id = String(obj.media_id ?? '').trim();
          if (id) likedIds.add(id);
        }
      }
    }

    const publications: ProviderPublicationItem[] = await Promise.all(
      visibleForViewer.map(async (item) => {
        const signed = await signPrivateMediaPath(client, item.objectPath);
        if (signed.isUnavailable) {
          warnings.push(`Média privé non signé (${item.id}).`);
        }
        const st = statsMap.get(item.id);
        return {
          ...item,
          signedUrl: signed.signedUrl,
          isUnavailable: signed.isUnavailable,
          likesCount: st?.likesCount ?? 0,
          commentsCount: st?.commentsCount ?? 0,
          viewsCount: st?.viewsCount ?? 0,
          likedByViewer: likedIds.has(item.id),
        };
      }),
    );

    const rawDisplayName = String(row.display_name ?? '').trim();
    const fallbackPersonName = pubObj
      ? [pubObj.first_name, pubObj.last_name]
          .map((x) => String(x ?? '').trim())
          .filter(Boolean)
          .join(' ')
      : '';
    const displayName = rawDisplayName || fallbackPersonName || 'Prestataire SUNGA';

    const commune = String(row.commune ?? pubObj?.commune ?? '').trim() || null;
    const neighborhood =
      String(row.neighborhood ?? pubObj?.neighborhood ?? '').trim() || null;
    const locationLabel =
      [commune, neighborhood].filter(Boolean).join(' · ') || null;

    const rawAvatarPath =
      String(row.avatar_path ?? pubObj?.avatar_path ?? '').trim() || null;
    const avatarUrl = rawAvatarPath ? getSungaAvatarPublicUrl(rawAvatarPath) : null;

    const verificationBadgeStatus = String(
      row.verification_badge_status ?? 'unverified',
    ).toLowerCase();
    const isVerified = verificationBadgeStatus === 'verified';

    const yearsRaw =
      row.years_experience === null || row.years_experience === undefined
        ? null
        : Number(row.years_experience);
    const yearsExperience =
      yearsRaw !== null && Number.isFinite(yearsRaw) && yearsRaw >= 0
        ? Math.floor(yearsRaw)
        : null;

    const createdAt =
      typeof row.created_at === 'string' && row.created_at.trim()
        ? row.created_at.trim()
        : null;

    const totalLikesCount = computeUniqueTotalLikes(publications);
    const noteSummary = resolveProviderNoteSummary(
      (repRes.data ?? null) as Record<string, unknown> | null,
      reviews,
    );

    return {
      status: 'loaded',
      data: {
        providerId: cleanId,
        isOwner,
        isPubliclyAccessible,
        accountStatus: String(row.account_status ?? 'pending').toLowerCase(),
        isVisible: row.is_visible === true,
        displayName,
        initials: buildProviderInitials(displayName),
        specialty,
        commune,
        neighborhood,
        locationLabel,
        bio: String(row.bio ?? '').trim() || null,
        isVerified,
        verificationBadgeStatus,
        avatarPath: rawAvatarPath,
        avatarUrl,
        cover: coverState,
        yearsExperience,
        yearsExperienceLabel: formatExperienceYears(yearsExperience),
        createdAt,
        seniorityLabel: formatProviderSeniority(createdAt),
        minPrice: parseNullableNumericPrice(row.min_price),
        maxPrice: parseNullableNumericPrice(row.max_price),
        currency: normalizeProviderServiceCurrency(row.currency),
        serviceAreas,
        services,
        publications,
        reviews,
        totalLikesCount,
        noteSummary,
        subscription: subscriptionState,
        warnings,
      },
    };
  } catch (err) {
    return {
      status: 'error',
      message:
        err instanceof Error
          ? err.message
          : 'Erreur inattendue lors du chargement du profil prestataire.',
    };
  }
}

export async function fetchFullProviderProfile(params: {
  providerId: string;
  viewerUserId?: string | null;
  isOwner?: boolean;
}): Promise<ProviderProfileLoadOutcome> {
  if (!isSupabaseConfigured()) {
    return {
      status: 'unconfigured',
      message: 'Connexion Supabase requise pour charger ce profil prestataire.',
    };
  }
  const client = getSupabaseClient();
  if (!client) {
    return {
      status: 'unconfigured',
      message: 'Client Supabase indisponible.',
    };
  }
  return fetchFullProviderProfileWithClient(
    client as unknown as ProviderProfileQueryClient,
    params,
  );
}

export interface UpdateOwnProviderProfileInput {
  providerId: string;
  displayName: string;
  bio: string;
  yearsExperience: number | null;
  commune: string;
  neighborhood: string;
  minPrice: number | null;
  maxPrice: number | null;
  currency: 'CDF' | 'USD';
  serviceAreas?: string[];
  firstName?: string;
  lastName?: string;
  phoneE164?: string | null;
}

export async function updateOwnProviderProfileWithClient(
  client: ProviderProfileQueryClient,
  input: UpdateOwnProviderProfileInput,
): Promise<{ success: boolean; error?: string; warning?: string }> {
  const displayName = input.displayName.trim();
  if (displayName.length < 2) {
    return {
      success: false,
      error: 'Le nom professionnel doit contenir au moins 2 caractères.',
    };
  }
  if (!input.commune.trim()) {
    return { success: false, error: 'Veuillez sélectionner votre commune.' };
  }
  if (
    input.minPrice !== null &&
    input.maxPrice !== null &&
    input.maxPrice < input.minPrice
  ) {
    return {
      success: false,
      error: 'Le tarif maximum doit être supérieur ou égal au tarif minimum.',
    };
  }

  const updateChain = (client.from('provider_profiles') as {
    update: (payload: Record<string, unknown>) => {
      eq: (col: string, val: string) => Promise<{
        error: { message?: string; code?: string } | null;
      }>;
    };
  })
    .update({
      display_name: displayName,
      bio: input.bio.trim() || null,
      years_experience: input.yearsExperience,
      commune: input.commune.trim(),
      neighborhood: input.neighborhood.trim() || null,
      min_price: input.minPrice,
      max_price: input.maxPrice,
      currency: input.currency,
    })
    .eq('user_id', input.providerId);

  const { error } = await updateChain;
  if (error) {
    if (isPermissionOrRlsError(error)) {
      return {
        success: false,
        error: 'Modification refusée : connectez-vous avec votre compte prestataire.',
      };
    }
    return {
      success: false,
      error: error.message || 'Impossible d’enregistrer les modifications du profil.',
    };
  }

  const warnings: string[] = [];

  // Synchroniser les informations personnelles (profiles) si fournies
  if (
    input.firstName !== undefined ||
    input.lastName !== undefined ||
    input.phoneE164 !== undefined
  ) {
    try {
      const profilePayload: Record<string, unknown> = {
        commune: input.commune.trim(),
        neighborhood: input.neighborhood.trim() || null,
      };
      if (input.firstName !== undefined && input.firstName.trim().length > 0) {
        profilePayload.first_name = input.firstName.trim();
      }
      if (input.lastName !== undefined && input.lastName.trim().length > 0) {
        profilePayload.last_name = input.lastName.trim();
      }
      if (input.phoneE164 !== undefined) {
        profilePayload.phone_e164 = input.phoneE164?.trim() || null;
      }
      const profilesApi = client.from('profiles') as {
        update?: (payload: Record<string, unknown>) => {
          eq: (col: string, val: string) => Promise<{
            error: { message?: string; code?: string } | null;
          }>;
        };
      };
      if (typeof profilesApi.update === 'function') {
        const { error: profErr } = await profilesApi
          .update(profilePayload)
          .eq('id', input.providerId);
        if (profErr) {
          warnings.push('Certaines informations personnelles n’ont pas pu être synchronisées.');
        }
      }
    } catch {
      warnings.push('Certaines informations personnelles n’ont pas pu être synchronisées.');
    }
  }

  // Synchroniser les zones d'intervention (service_areas) si fournies
  if (Array.isArray(input.serviceAreas)) {
    const desired = Array.from(
      new Set(input.serviceAreas.map((c) => c.trim()).filter(Boolean)),
    );
    try {
      const areasApi = client.from('service_areas') as {
        select?: (cols: string) => {
          eq: (col: string, val: string) => Promise<{
            data: unknown;
            error: { message?: string; code?: string } | null;
          }>;
        };
        insert?: (rows: Record<string, unknown>[]) => Promise<{
          error: { message?: string; code?: string } | null;
        }>;
        delete?: () => {
          in: (col: string, vals: string[]) => Promise<{
            error: { message?: string; code?: string } | null;
          }>;
        };
      };
      if (
        typeof areasApi.select === 'function' &&
        typeof areasApi.insert === 'function' &&
        typeof areasApi.delete === 'function'
      ) {
        const existingRes = await areasApi
          .select('id, commune')
          .eq('provider_id', input.providerId);
        if (!existingRes.error && Array.isArray(existingRes.data)) {
          const existingRows = existingRes.data as Array<{ id?: unknown; commune?: unknown }>;
          const existingByCommune = new Map<string, string>();
          for (const row of existingRows) {
            const c = String(row.commune ?? '').trim();
            const id = String(row.id ?? '').trim();
            if (c && id) existingByCommune.set(c, id);
          }

          const toInsert = desired
            .filter((c) => !existingByCommune.has(c))
            .map((commune) => ({ provider_id: input.providerId, commune }));
          const desiredSet = new Set(desired);
          const toDeleteIds = existingRows
            .filter((row) => !desiredSet.has(String(row.commune ?? '').trim()))
            .map((row) => String(row.id ?? '').trim())
            .filter(Boolean);

          if (toDeleteIds.length > 0) {
            const delRes = await areasApi.delete().in('id', toDeleteIds);
            if (delRes.error) {
              warnings.push('Impossible de retirer certaines zones d’intervention.');
            }
          }
          if (toInsert.length > 0) {
            const insRes = await areasApi.insert(toInsert);
            if (insRes.error) {
              warnings.push('Impossible d’ajouter certaines zones d’intervention.');
            }
          }
        }
      }
    } catch {
      warnings.push('Les zones d’intervention n’ont pas pu être synchronisées.');
    }
  }

  return {
    success: true,
    warning: warnings.length > 0 ? warnings.join(' ') : undefined,
  };
}

export async function updateOwnProviderProfile(
  input: UpdateOwnProviderProfileInput,
): Promise<{ success: boolean; error?: string; warning?: string }> {
  if (!isSupabaseConfigured()) {
    return { success: false, error: 'Supabase non configuré.' };
  }
  const session = await getActiveSupabaseSession();
  const authUid = session?.user?.id ?? null;
  if (!authUid || authUid !== input.providerId) {
    return {
      success: false,
      error: 'Session expirée ou non autorisée. Reconnectez-vous.',
    };
  }
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, error: 'Client Supabase indisponible.' };
  }
  return updateOwnProviderProfileWithClient(
    client as unknown as ProviderProfileQueryClient,
    input,
  );
}

export async function uploadProviderAvatarWithClient(
  client: ProviderProfileQueryClient,
  params: {
    authUid: string;
    file: File;
  },
): Promise<{ success: boolean; avatarPath?: string; avatarUrl?: string | null; error?: string }> {
  const normalizedMime = normalizePhotoMimeType(params.file.type, params.file.name);
  const specCheck = validateAvatarFileSpec({
    mimeType: normalizedMime,
    sizeBytes: params.file.size,
  });
  if (!specCheck.isValid) {
    return {
      success: false,
      error: specCheck.error || 'Format de photo non accepté.',
    };
  }

  const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const storagePath = buildSungaAvatarStoragePath(
    params.authUid,
    normalizedMime,
    uniqueId,
  );
  const bucket = client.storage?.from(AVATAR_BUCKET_NAME);
  if (!bucket?.upload) {
    return { success: false, error: 'Service Storage avatar indisponible.' };
  }

  const uploadRes = await bucket.upload(storagePath, params.file, {
    contentType: normalizedMime,
    upsert: true,
  });
  if (uploadRes.error) {
    return {
      success: false,
      error: uploadRes.error.message || 'Impossible d’envoyer la photo de profil.',
    };
  }

  const finalPath = uploadRes.data?.path ?? storagePath;
  const { error: dbError } = await (client.from('provider_profiles') as {
    update: (payload: Record<string, unknown>) => {
      eq: (col: string, val: string) => Promise<{
        error: { message?: string; code?: string } | null;
      }>;
    };
  })
    .update({ avatar_path: finalPath })
    .eq('user_id', params.authUid);

  if (dbError) {
    if (bucket.remove) {
      await bucket.remove([finalPath]).catch(() => {});
    }
    return {
      success: false,
      error: dbError.message || 'Impossible de lier la photo de profil.',
    };
  }

  return {
    success: true,
    avatarPath: finalPath,
    avatarUrl: getSungaAvatarPublicUrl(finalPath),
  };
}

export async function uploadProviderAvatar(file: File): Promise<{
  success: boolean;
  avatarPath?: string;
  avatarUrl?: string | null;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { success: false, error: 'Supabase non configuré.' };
  }
  const session = await getActiveSupabaseSession();
  const authUid = session?.user?.id ?? null;
  if (!authUid) {
    return { success: false, error: 'Reconnectez-vous pour modifier votre avatar.' };
  }
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, error: 'Client Supabase indisponible.' };
  }
  return uploadProviderAvatarWithClient(
    client as unknown as ProviderProfileQueryClient,
    { authUid, file },
  );
}

export function buildProviderCoverStoragePath(
  authUid: string,
  mimeType: string,
  nowMs: number = Date.now(),
): string {
  const ext =
    mimeType === 'image/png'
      ? 'png'
      : mimeType === 'image/webp'
        ? 'webp'
        : 'jpg';
  const nonce = Math.random().toString(36).slice(2, 8);
  return `${authUid}/cover/cover-${nowMs}-${nonce}.${ext}`;
}

export async function uploadProviderCoverWithClient(
  client: ProviderProfileQueryClient,
  params: {
    authUid: string;
    file: File;
    previousCoverPath?: string | null;
  },
): Promise<{
  success: boolean;
  coverPath?: string;
  signedUrl?: string | null;
  isUnavailable?: boolean;
  migrationPending?: boolean;
  error?: string;
}> {
  if (!isValidSupabaseUuid(params.authUid)) {
    return {
      success: false,
      error: 'Session prestataire invalide. Reconnectez-vous.',
    };
  }

  const normalizedMime = normalizePhotoMimeType(params.file.type, params.file.name);
  const ext = params.file.name.split('.').pop()?.toLowerCase() ?? '';
  const effectiveMime = ALLOWED_PROVIDER_PHOTO_MIME_TYPES.has(normalizedMime)
    ? normalizedMime
    : ext === 'png'
      ? 'image/png'
      : ext === 'webp'
        ? 'image/webp'
        : ext === 'jpg' || ext === 'jpeg'
          ? 'image/jpeg'
          : '';
  if (!effectiveMime) {
    return {
      success: false,
      error: 'Format de couverture non pris en charge (JPEG, PNG ou WebP uniquement).',
    };
  }
  if (params.file.size <= 0) {
    return { success: false, error: 'Le fichier sélectionné est vide.' };
  }
  if (params.file.size > MAX_PROVIDER_PHOTO_SIZE_BYTES) {
    return {
      success: false,
      error: 'L’image de couverture dépasse la taille maximale autorisée.',
    };
  }

  const storagePath = buildProviderCoverStoragePath(params.authUid, effectiveMime);
  const bucket = client.storage?.from(PRIVATE_PROVIDER_MEDIA_BUCKET);
  if (!bucket?.upload) {
    return { success: false, error: 'Service Storage indisponible.' };
  }

  const uploadRes = await bucket.upload(storagePath, params.file, {
    contentType: effectiveMime,
    upsert: false,
  });

  if (uploadRes.error) {
    return {
      success: false,
      error: isPermissionOrRlsError(uploadRes.error)
        ? 'Envoi refusé par les règles de stockage. Reconnectez-vous en tant que prestataire.'
        : uploadRes.error.message || 'Impossible d’envoyer la bannière.',
    };
  }

  const finalPath = uploadRes.data?.path ?? storagePath;
  const { error: dbError } = await (client.from('provider_profiles') as {
    update: (payload: Record<string, unknown>) => {
      eq: (col: string, val: string) => Promise<{
        error: { message?: string; code?: string } | null;
      }>;
    };
  })
    .update({ cover_image_path: finalPath })
    .eq('user_id', params.authUid);

  if (dbError) {
    if (bucket.remove) {
      await bucket.remove([finalPath]).catch(() => {});
    }
    if (isSchemaColumnOrTableMissingError(dbError)) {
      return {
        success: false,
        migrationPending: true,
        error:
          'Migration SQL requise sur Supabase : la colonne `cover_image_path` n’est pas encore déployée (voir migration locale `20261225_provider_cover_and_subscriptions_draft.sql`).',
      };
    }
    return {
      success: false,
      error: dbError.message || 'Impossible d’enregistrer la bannière sur le profil.',
    };
  }

  const prevPath = params.previousCoverPath?.trim() || '';
  if (
    prevPath &&
    prevPath !== finalPath &&
    prevPath.startsWith(`${params.authUid}/cover/`) &&
    bucket.remove
  ) {
    await bucket.remove([prevPath]).catch(() => {});
  }

  const signed = await signPrivateMediaPath(client, finalPath);
  return {
    success: true,
    coverPath: finalPath,
    signedUrl: signed.signedUrl,
    isUnavailable: signed.isUnavailable,
  };
}

export async function uploadProviderCover(
  file: File,
  options?: { previousCoverPath?: string | null },
): Promise<{
  success: boolean;
  coverPath?: string;
  signedUrl?: string | null;
  isUnavailable?: boolean;
  migrationPending?: boolean;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { success: false, error: 'Supabase non configuré.' };
  }
  const session = await getActiveSupabaseSession();
  const authUid = session?.user?.id ?? null;
  if (!authUid) {
    return { success: false, error: 'Reconnectez-vous pour modifier la bannière.' };
  }
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, error: 'Client Supabase indisponible.' };
  }
  return uploadProviderCoverWithClient(
    client as unknown as ProviderProfileQueryClient,
    {
      authUid,
      file,
      previousCoverPath: options?.previousCoverPath ?? null,
    },
  );
}

export async function toggleProviderSubscriptionWithClient(
  client: ProviderProfileQueryClient,
  params: {
    subscriberId: string;
    providerId: string;
    currentlyFollowing: boolean;
  },
): Promise<{
  success: boolean;
  isFollowing?: boolean;
  followerCount?: number | null;
  migrationPending?: boolean;
  error?: string;
}> {
  if (!isValidSupabaseUuid(params.subscriberId) || !isValidSupabaseUuid(params.providerId)) {
    return { success: false, error: 'Identifiant utilisateur invalide.' };
  }
  if (params.subscriberId === params.providerId) {
    return {
      success: false,
      error: 'Vous ne pouvez pas vous abonner à votre propre profil.',
    };
  }

  if (params.currentlyFollowing) {
    const delRes = await (client.from('provider_subscriptions') as {
      delete: () => {
        eq: (
          c1: string,
          v1: string,
        ) => {
          eq: (c2: string, v2: string) => Promise<{
            error: { message?: string; code?: string } | null;
          }>;
        };
      };
    })
      .delete()
      .eq('subscriber_id', params.subscriberId)
      .eq('provider_id', params.providerId);

    if (delRes.error) {
      if (isSchemaColumnOrTableMissingError(delRes.error)) {
        return {
          success: false,
          migrationPending: true,
          error:
            'Système d’abonnement prêt localement : appliquez d’abord la migration SQL `provider_subscriptions` sur Supabase.',
        };
      }
      if (isPermissionOrRlsError(delRes.error)) {
        return {
          success: false,
          error: 'Désabonnement refusé par la politique de sécurité.',
        };
      }
      return {
        success: false,
        error: delRes.error.message || 'Impossible de se désabonner.',
      };
    }
  } else {
    const insRes = await (client.from('provider_subscriptions') as {
      insert: (payload: Record<string, unknown>) => Promise<{
        error: { message?: string; code?: string } | null;
      }>;
    }).insert({
      subscriber_id: params.subscriberId,
      provider_id: params.providerId,
    });

    if (insRes.error && insRes.error.code !== '23505') {
      if (isSchemaColumnOrTableMissingError(insRes.error)) {
        return {
          success: false,
          migrationPending: true,
          error:
            'Système d’abonnement prêt localement : appliquez d’abord la migration SQL `provider_subscriptions` sur Supabase.',
        };
      }
      if (String(insRes.error.code ?? '') === '23514') {
        return {
          success: false,
          error: 'Vous ne pouvez pas vous abonner à votre propre profil.',
        };
      }
      if (isPermissionOrRlsError(insRes.error)) {
        return {
          success: false,
          error: 'Action refusée par la politique de sécurité.',
        };
      }
      return {
        success: false,
        error: insRes.error.message || 'Impossible de finaliser l’abonnement.',
      };
    }
  }

  const nextState = await fetchProviderSubscriptionState(
    client,
    params.providerId,
    params.subscriberId,
  );

  if (nextState.status === 'error') {
    return {
      success: false,
      error:
        nextState.errorMessage ||
        'Abonnement mis à jour, mais impossible d’actualiser les compteurs.',
    };
  }

  return {
    success: true,
    isFollowing:
      nextState.status === 'ready'
        ? nextState.isFollowing
        : !params.currentlyFollowing,
    followerCount: nextState.followerCount,
  };
}

export async function toggleProviderSubscription(params: {
  providerId: string;
  currentlyFollowing: boolean;
}): Promise<{
  success: boolean;
  isFollowing?: boolean;
  followerCount?: number | null;
  migrationPending?: boolean;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return {
      success: false,
      error: 'Connectez Supabase pour gérer les abonnements.',
    };
  }
  const session = await getActiveSupabaseSession();
  const subscriberId = session?.user?.id ?? null;
  if (!subscriberId) {
    return {
      success: false,
      error: 'Connectez-vous à votre compte SUNGA pour vous abonner.',
    };
  }
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, error: 'Client Supabase indisponible.' };
  }
  return toggleProviderSubscriptionWithClient(
    client as unknown as ProviderProfileQueryClient,
    {
      subscriberId,
      providerId: params.providerId,
      currentlyFollowing: params.currentlyFollowing,
    },
  );
}

export async function fetchProviderSubscriptionsBatchWithClient(
  client: ProviderProfileQueryClient,
  providerIds: readonly string[],
  viewerUserId: string | null = null,
): Promise<Map<string, { isFollowing: boolean; followerCount: number | null }>> {
  const result = new Map<string, { isFollowing: boolean; followerCount: number | null }>();
  if (!Array.isArray(providerIds) || providerIds.length === 0) return result;

  for (const id of providerIds) {
    const summary = await fetchProviderSubscriptionSummaryWithClient(client, id, viewerUserId);
    result.set(id, {
      isFollowing: summary.isFollowing,
      followerCount: summary.followerCount,
    });
  }
  return result;
}

