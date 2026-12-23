import {
  DemoProvider,
  ProviderDemoReview,
  RealisationMediaItem,
  ServiceCategoryId,
} from '../data/sungaMockData';
import {
  getSupabaseClient,
  getSungaAvatarPublicUrl,
  isSupabaseConfigured,
} from './supabaseClient';

export const PRIVATE_PROVIDER_MEDIA_BUCKET = 'sunga-provider-media';
export const PRIVATE_MEDIA_SIGNED_URL_TTL_SECONDS = 3600;

export type PrivateMediaUnavailableReason =
  | 'empty_path'
  | 'client_unavailable'
  | 'signing_failed'
  | 'public_url_forbidden';

export interface ResolvedPrivateMediaResult {
  url: string | null;
  isUnavailable: boolean;
  reason?: PrivateMediaUnavailableReason;
}

export interface FetchProvidersResult {
  providers: DemoProvider[];
  isConfigured: boolean;
  error?: string;
  warnings: string[];
}

export interface StorageBucketSigningClient {
  createSignedUrl: (
    path: string,
    expiresIn: number,
  ) => Promise<{
    data: { signedUrl?: string | null } | null;
    error: { message?: string } | null;
  }>;
}

export interface ProviderQueryClient {
  from: (table: string) => unknown;
  storage?: {
    from: (bucket: string) => StorageBucketSigningClient;
  };
}

const KNOWN_CATEGORY_IDS = new Set<ServiceCategoryId>([
  'plomberie',
  'electricite',
  'mecanique',
  'reparation-telephone',
  'informatique',
  'menage',
  'livraison',
  'autres',
]);

// Statuts reconnus entre le schéma initial (approved) et la migration de durcissement v1.9 (active / approved).
export const ELIGIBLE_PROVIDER_ACCOUNT_STATUSES = ['approved', 'active'] as const;

export function isEligiblePublicProvider(row: Record<string, unknown>): boolean {
  const status = String(row.account_status ?? '').trim().toLowerCase();
  const isVisible = row.is_visible === true;
  return (
    (ELIGIBLE_PROVIDER_ACCOUNT_STATUSES as readonly string[]).includes(status) &&
    isVisible
  );
}

/**
 * Résout une URL signée pour le bucket strictement privé `sunga-provider-media`.
 * Ne se replie JAMAIS vers une URL publique : en cas d'échec ou d'absence de chemin,
 * retourne `{ url: null, isUnavailable: true }` pour afficher un état média indisponible.
 */
export async function resolvePrivateMediaUrl(
  client: ProviderQueryClient | null | undefined,
  rawPathOrUrl: string,
): Promise<ResolvedPrivateMediaResult> {
  const trimmed = rawPathOrUrl.trim();
  if (!trimmed) {
    return {
      url: null,
      isUnavailable: true,
      reason: 'empty_path',
    };
  }

  // Rejeter explicitement toute URL publique pointant vers le bucket privé
  if (trimmed.includes(`/storage/v1/object/public/${PRIVATE_PROVIDER_MEDIA_BUCKET}/`)) {
    return {
      url: null,
      isUnavailable: true,
      reason: 'public_url_forbidden',
    };
  }

  // Accepter une URL déjà signée ou externe non publique sans tenter de la re-signer
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  ) {
    return {
      url: trimmed,
      isUnavailable: false,
    };
  }

  if (!client?.storage) {
    return {
      url: null,
      isUnavailable: true,
      reason: 'client_unavailable',
    };
  }

  const normalizedPath = trimmed.replace(/^\/+/, '');
  try {
    const bucket = client.storage.from(PRIVATE_PROVIDER_MEDIA_BUCKET);
    const { data, error } = await bucket.createSignedUrl(
      normalizedPath,
      PRIVATE_MEDIA_SIGNED_URL_TTL_SECONDS,
    );
    if (!error && data?.signedUrl && typeof data.signedUrl === 'string') {
      // Garantie supplémentaire : vérifier que Supabase n'a pas renvoyé une URL publique
      if (data.signedUrl.includes(`/storage/v1/object/public/${PRIVATE_PROVIDER_MEDIA_BUCKET}/`)) {
        return {
          url: null,
          isUnavailable: true,
          reason: 'public_url_forbidden',
        };
      }
      return {
        url: data.signedUrl,
        isUnavailable: false,
      };
    }
    return {
      url: null,
      isUnavailable: true,
      reason: 'signing_failed',
    };
  } catch {
    return {
      url: null,
      isUnavailable: true,
      reason: 'signing_failed',
    };
  }
}

function parseValidRating(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'string' && raw.trim() === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 1 || num > 5) return null;
  return num;
}

function formatReviewDate(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function computeInitials(fullName: string): string {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 0);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

function mapCategoryId(raw: unknown): { categoryId: ServiceCategoryId; categoryKnown: boolean } {
  if (typeof raw === 'string') {
    const normalized = raw.trim().toLowerCase() as ServiceCategoryId;
    if (KNOWN_CATEGORY_IDS.has(normalized)) {
      return { categoryId: normalized, categoryKnown: true };
    }
  }
  return { categoryId: 'autres', categoryKnown: false };
}

/**
 * Charge les prestataires éligibles via un client Supabase injectable (testable unitairement).
 * - Filtre strictement `account_status IN ('approved', 'active')` et `is_visible = true`.
 * - Filtre strictement les médias approuvés (`is_approved === true`) et les avis publiés (`status === 'published'`).
 * - N'invente aucune note (`4.8`), disponibilité (`true`), tarif (`20000`), expérience (`3`), auteur ou date d'avis.
 * - N'utilise aucun repli vers une URL publique pour le bucket privé `sunga-provider-media`.
 */
export async function fetchActiveProvidersWithClient(
  client: ProviderQueryClient,
): Promise<FetchProvidersResult> {
  const warnings: string[] = [];

  try {
    // 1. Profils prestataires approuvés/actifs et visibles uniquement
    const profilesQuery = client.from('provider_profiles') as {
      select: (cols: string) => {
        in: (col: string, vals: readonly string[]) => {
          eq: (
            col: string,
            val: boolean,
          ) => Promise<{ data: unknown; error: { message?: string } | null }>;
        };
      };
    };

    const { data: rawProfiles, error: profilesErr } = await profilesQuery
      .select('*')
      .in('account_status', ELIGIBLE_PROVIDER_ACCOUNT_STATUSES)
      .eq('is_visible', true);

    if (profilesErr) {
      return {
        providers: [],
        isConfigured: true,
        error: profilesErr.message || 'Impossible de charger les profils prestataires.',
        warnings,
      };
    }

    if (!rawProfiles || !Array.isArray(rawProfiles)) {
      return {
        providers: [],
        isConfigured: true,
        warnings,
      };
    }

    const providers: DemoProvider[] = [];

    for (const rawRow of rawProfiles) {
      const row = rawRow as Record<string, unknown>;
      if (!isEligiblePublicProvider(row)) continue;

      const userId = String(row.user_id ?? '').trim();
      if (!userId) continue;

      let servicesRaw: Record<string, unknown>[] = [];
      let mediaRaw: Record<string, unknown>[] = [];
      let reviewsRaw: Record<string, unknown>[] = [];
      let profileObj: Record<string, unknown> = {};

      // Services du prestataire
      try {
        const sQuery = client.from('provider_services') as {
          select: (cols: string) => {
            eq: (col: string, val: string) => Promise<{ data: unknown; error: { message?: string } | null }>;
          };
        };
        const sRes = await sQuery.select('*').eq('provider_id', userId);
        if (sRes.error) {
          warnings.push(`provider_services (${userId}) : ${sRes.error.message ?? 'erreur de lecture'}`);
        } else if (Array.isArray(sRes.data)) {
          servicesRaw = sRes.data as Record<string, unknown>[];
        }
      } catch {
        warnings.push(`provider_services (${userId}) : échec de lecture.`);
      }

      // Médias privés du prestataire (filtrés strictement sur is_approved === true)
      try {
        const mQuery = client.from('provider_media') as {
          select: (cols: string) => {
            eq: (col: string, val: string) => Promise<{ data: unknown; error: { message?: string } | null }>;
          };
        };
        const mRes = await mQuery.select('*').eq('provider_id', userId);
        if (mRes.error) {
          warnings.push(`provider_media (${userId}) : ${mRes.error.message ?? 'erreur de lecture'}`);
        } else if (Array.isArray(mRes.data)) {
          mediaRaw = mRes.data as Record<string, unknown>[];
        }
      } catch {
        warnings.push(`provider_media (${userId}) : échec de lecture.`);
      }

      // Avis publiés uniquement
      try {
        const rQuery = client.from('reviews') as {
          select: (cols: string) => {
            eq: (col: string, val: string) => {
              eq?: (col2: string, val2: string) => Promise<{ data: unknown; error: { message?: string } | null }>;
            } & Promise<{ data: unknown; error: { message?: string } | null }>;
          };
        };
        const rStep = rQuery.select('*').eq('provider_id', userId);
        const rRes =
          typeof rStep.eq === 'function'
            ? await rStep.eq('status', 'published')
            : await rStep;
        if (rRes.error) {
          warnings.push(`reviews (${userId}) : ${rRes.error.message ?? 'erreur de lecture'}`);
        } else if (Array.isArray(rRes.data)) {
          reviewsRaw = rRes.data as Record<string, unknown>[];
        }
      } catch {
        warnings.push(`reviews (${userId}) : échec de lecture.`);
      }

      // Lecture publique via la vue sécurisée `public_profiles` uniquement (jamais de repli vers `profiles`)
      try {
        const pQuery = client.from('public_profiles') as {
          select: (cols: string) => {
            eq: (col: string, val: string) => {
              maybeSingle: () => Promise<{ data: unknown; error: { message?: string } | null }>;
            };
          };
        };
        const pRes = await pQuery.select('*').eq('id', userId).maybeSingle();
        if (pRes.error) {
          warnings.push(`public_profiles (${userId}) : ${pRes.error.message ?? 'vue indisponible'}`);
        } else if (pRes.data && typeof pRes.data === 'object') {
          profileObj = pRes.data as Record<string, unknown>;
        }
      } catch {
        warnings.push(`public_profiles (${userId}) : vue indisponible.`);
      }

      const firstName = String(profileObj.first_name ?? '').trim();
      const lastName = String(profileObj.last_name ?? '').trim();
      const displayName = String(row.display_name ?? '').trim();
      const fullName = displayName || `${firstName} ${lastName}`.trim() || 'Prestataire';
      const initials = computeInitials(fullName);

      // Services actifs (si la colonne is_active est absente du schéma initial, ne pas exclure arbitrairement)
      const servicesArr = servicesRaw.filter((s) => s.is_active !== false);
      // Médias approuvés UNIQUEMENT (is_approved === true strict)
      const mediaArr = mediaRaw.filter((m) => m.is_approved === true);
      // Avis publiés UNIQUEMENT
      const reviewsArr = reviewsRaw.filter(
        (r) => String(r.status ?? '').trim().toLowerCase() === 'published',
      );

      // Calcul honnête des notes sans note fictive (pas de 4.8 par défaut)
      const validRatings = reviewsArr
        .map((r) => parseValidRating(r.rating))
        .filter((val): val is number => val !== null);
      const hasRating = validRatings.length > 0;
      const avgRating = hasRating
        ? Number((validRatings.reduce((acc, val) => acc + val, 0) / validRatings.length).toFixed(1))
        : 0;

      const minPrice =
        typeof row.min_price === 'number' && Number.isFinite(row.min_price)
          ? row.min_price
          : null;
      const currency = String(row.currency ?? 'CDF').trim() || 'CDF';

      const avatarPath =
        (typeof row.avatar_path === 'string' && row.avatar_path.trim()) ||
        (typeof profileObj.avatar_path === 'string' && profileObj.avatar_path.trim()) ||
        null;
      const avatarUrl = avatarPath ? (getSungaAvatarPublicUrl(avatarPath) ?? '') : '';

      // Résolution signée stricte des médias privés du bucket `sunga-provider-media`
      const realisationGallery: RealisationMediaItem[] = await Promise.all(
        mediaArr.map(async (m, idx) => {
          const rawUrl = String(m.media_url ?? '');
          const resolved = await resolvePrivateMediaUrl(client, rawUrl);
          if (resolved.isUnavailable) {
            warnings.push(
              `Média privé indisponible (${String(m.id ?? idx)}) : ${resolved.reason ?? 'signing_failed'}.`,
            );
          }
          return {
            id: String(m.id ?? `real-${idx}`),
            title: String(m.title ?? '').trim(),
            caption: String(m.caption ?? m.title ?? '').trim(),
            mediaUrl: resolved.url ?? '',
            storagePath: rawUrl.trim() || undefined,
            isUnavailable: resolved.isUnavailable,
            unavailableReason:
              resolved.reason === 'public_url_forbidden'
                ? 'signing_failed'
                : resolved.reason,
          };
        }),
      );

      const portfolioPlaceholders = realisationGallery
        .filter((g) => !g.isUnavailable && g.mediaUrl.length > 0)
        .map((g) => g.mediaUrl);

      const mappedReviews: ProviderDemoReview[] = reviewsArr
        .map((r, idx): ProviderDemoReview | null => {
          const ratingValue = parseValidRating(r.rating);
          if (ratingValue === null) return null;
          return {
            id: String(r.id ?? `rev-${idx}`),
            author: typeof r.author_name === 'string' ? r.author_name.trim() : '',
            commune: typeof r.commune === 'string' ? r.commune.trim() : '',
            rating: ratingValue,
            comment: String(r.comment ?? '').trim(),
            dateLabel: formatReviewDate(r.created_at),
          };
        })
        .filter((item): item is ProviderDemoReview => item !== null);

      const { categoryId, categoryKnown } = mapCategoryId(row.category_id);
      const yearsExperienceKnown =
        typeof row.years_experience === 'number' &&
        Number.isFinite(row.years_experience) &&
        row.years_experience >= 0;
      const availabilityKnown = typeof row.is_available_now === 'boolean';
      const profession = String(row.main_profession ?? '').trim();
      const commune = String(row.commune ?? '').trim();
      const bio = typeof row.bio === 'string' ? row.bio.trim() : '';
      const skills = servicesArr
        .map((s) => String(s.title ?? '').trim())
        .filter((s) => s.length > 0);

      providers.push({
        id: userId,
        fullName,
        initials,
        accentShade: '#FF7A00',
        profession: profession || 'Métier non précisé',
        categoryId,
        categoryKnown,
        commune,
        quartier: String(row.neighborhood ?? '').trim(),
        rating: avgRating,
        hasRating,
        reviewCount: mappedReviews.length,
        basePriceFc: minPrice ?? 0,
        hasBasePrice: minPrice !== null,
        priceLabel: minPrice !== null ? `${minPrice.toLocaleString('fr-FR')} ${currency}` : 'Sur devis',
        isVerified: String(row.verification_badge_status ?? '').trim() === 'verified',
        isAvailableNow: availabilityKnown ? Boolean(row.is_available_now) : false,
        availabilityKnown,
        isRecommended: false,
        yearsExperience: yearsExperienceKnown ? (row.years_experience as number) : 0,
        yearsExperienceKnown,
        skills,
        bio,
        shortDescription: bio,
        portfolioPlaceholders,
        videoDemoTitle: '',
        avatarMediaUrl: avatarUrl,
        realisationGallery,
        interventionZone: commune,
        availabilitySchedule: '',
        demoReviews: mappedReviews,
        isDemo: false,
      });
    }

    return {
      providers,
      isConfigured: true,
      warnings,
    };
  } catch (err) {
    return {
      providers: [],
      isConfigured: true,
      error: err instanceof Error ? err.message : 'Erreur inattendue lors du chargement des prestataires.',
      warnings,
    };
  }
}

export async function fetchActiveProvidersResult(): Promise<FetchProvidersResult> {
  if (!isSupabaseConfigured()) {
    return {
      providers: [],
      isConfigured: false,
      warnings: [],
    };
  }
  const client = getSupabaseClient();
  if (!client) {
    return {
      providers: [],
      isConfigured: false,
      error: 'Client Supabase indisponible.',
      warnings: [],
    };
  }
  return fetchActiveProvidersWithClient(client as unknown as ProviderQueryClient);
}

export async function fetchActiveProviders(): Promise<DemoProvider[]> {
  const result = await fetchActiveProvidersResult();
  return result.providers;
}
