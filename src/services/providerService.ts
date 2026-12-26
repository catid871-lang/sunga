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
import { isVerificationBadgeValid } from '../utils/sungaLogic';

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

// Projections explicites conformes au schéma SQL réel (aucun SELECT * ni colonne privée).
// ATTENTION : `PUBLIC_PROFILE_SELECT_COLUMNS` cible la vue publique `public_profiles`
// (distincte de la table `public.profiles`, qui ne possède ni `email` ni `avatar_path`).
export const PUBLIC_PROFILE_SELECT_COLUMNS =
  'id, first_name, last_name, commune, neighborhood, avatar_path, account_type';

export const PROVIDER_PROFILE_SEARCH_SELECT_COLUMNS =
  'user_id, display_name, bio, years_experience, min_price, max_price, currency, commune, neighborhood, is_visible, account_status, verification_badge_status, avatar_path, created_at';

export const CATEGORIES_PUBLIC_SELECT_COLUMNS = 'id, name, slug, is_active';

export const CONFIRMED_PROVIDER_SERVICES_COLUMNS = [
  'id',
  'provider_id',
  'category_id',
  'title',
  'description',
  'price_from',
  'price_to',
  'currency',
  'is_active',
  'created_at',
] as const;

export const PROVIDER_SERVICES_PUBLIC_SELECT_COLUMNS =
  'id, provider_id, category_id, title, description, price_from, price_to, currency, is_active, created_at';

export type ProviderServiceCurrency = 'CDF' | 'USD';

export function parseNullableNumericPrice(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'string') {
    const trimmed = raw.trim().replace(/\s+/g, '').replace(',', '.');
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 ? raw : null;
  }
  return null;
}

export function normalizeProviderServiceCurrency(raw: unknown): ProviderServiceCurrency {
  const code = String(raw ?? '').trim().toUpperCase();
  if (code === 'USD' || code === '$') return 'USD';
  return 'CDF';
}

/**
 * Formate le tarif d'une prestation (`provider_services`) à partir des colonnes réelles :
 * `price_from`, `price_to`, `currency`.
 * - Prix fixe (`price_from === price_to`) : ex. `30 000 CDF`
 * - Fourchette (`price_from !== price_to`) : ex. `25 000 – 50 000 CDF`
 * - Borne inférieure seule (`price_from` seul) : ex. `À partir de 25 000 CDF`
 * - Borne supérieure seule (`price_to` seul) : ex. `Jusqu’à 50 000 CDF`
 * - Non renseigné (`null` / `null`) : `Prix non renseigné`
 */
export function formatProviderServicePrice(
  priceFrom: unknown,
  priceTo: unknown,
  currency?: unknown,
): string {
  const from = parseNullableNumericPrice(priceFrom);
  const to = parseNullableNumericPrice(priceTo);
  const cur = normalizeProviderServiceCurrency(currency);

  if (from === null && to === null) {
    return 'Prix non renseigné';
  }
  if (from !== null && to !== null) {
    const low = Math.min(from, to);
    const high = Math.max(from, to);
    if (low === high) {
      return `${low.toLocaleString('fr-FR')} ${cur}`;
    }
    return `${low.toLocaleString('fr-FR')} – ${high.toLocaleString('fr-FR')} ${cur}`;
  }
  if (from !== null) {
    return `À partir de ${from.toLocaleString('fr-FR')} ${cur}`;
  }
  return `Jusqu’à ${to!.toLocaleString('fr-FR')} ${cur}`;
}

export const SERVICE_AREAS_PUBLIC_SELECT_COLUMNS = 'id, provider_id, commune';

export const REVIEWS_PUBLIC_SELECT_COLUMNS =
  'id, provider_id, rating, comment, is_verified_service, status, created_at';

export const PROVIDER_MEDIA_PUBLIC_SELECT_COLUMNS =
  'id, provider_id, media_type, object_path, caption, sort_order, is_visible, created_at, moderation_status';

export function isEligiblePublicProvider(row: Record<string, unknown>): boolean {
  const status = String(row.account_status ?? '').trim().toLowerCase();
  const isVisible = row.is_visible === true;
  return (
    (ELIGIBLE_PROVIDER_ACCOUNT_STATUSES as readonly string[]).includes(status) &&
    isVisible
  );
}

/**
 * Un média du portfolio prestataire est visible publiquement dès sa publication (sans badge bleu requis),
 * tant qu'il est visible et qu'il n'est ni `rejected`, ni `hidden`, ni `pending` côté modération stricte.
 */
export function isPubliclyApprovedProviderMediaRow(m: Record<string, unknown>): boolean {
  if (m.is_visible === false) return false;
  const modStatus = String(m.moderation_status ?? '').trim().toLowerCase();
  if (modStatus) {
    return modStatus === 'approved' || modStatus === 'published';
  }
  return m.is_approved === true || (m.is_approved === undefined && m.is_visible === true);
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

function extractEmbeddedCategoryMeta(rawCategories: unknown): {
  id: string;
  name: string;
  slug: string;
} | null {
  const item = Array.isArray(rawCategories)
    ? rawCategories[0]
    : rawCategories;
  if (!item || typeof item !== 'object') return null;
  const obj = item as Record<string, unknown>;
  const id = String(obj.id ?? '').trim();
  const name = String(obj.name ?? '').trim();
  const slug = String(obj.slug ?? '').trim();
  if (!id && !name && !slug) return null;
  return { id, name, slug };
}

function resolveProviderBusinessInfo(
  servicesArr: readonly Record<string, unknown>[],
  categoryMapById: ReadonlyMap<string, RemoteCategoryOption>,
): {
  profession: string;
  categoryId: ServiceCategoryId;
  categoryKnown: boolean;
  serviceCategoryIds: string[];
  skills: string[];
} {
  const skillsSet = new Map<string, string>();
  const categoryNamesSet = new Map<string, string>();
  const serviceCategoryIds = new Set<string>();
  let resolvedCategory: { categoryId: ServiceCategoryId; categoryKnown: boolean } = {
    categoryId: 'autres',
    categoryKnown: false,
  };

  for (const srv of servicesArr) {
    const title = String(srv.title ?? '').trim();
    if (title && !skillsSet.has(title.toLowerCase())) {
      skillsSet.set(title.toLowerCase(), title);
    }

    const rawCatId = typeof srv.category_id === 'string' ? srv.category_id.trim() : '';
    if (rawCatId) {
      serviceCategoryIds.add(rawCatId);
    }

    const embedded = extractEmbeddedCategoryMeta(srv.categories);
    const catMeta = rawCatId
      ? categoryMapById.get(rawCatId)
      : embedded?.id
        ? categoryMapById.get(embedded.id)
        : undefined;

    const categoryName = (catMeta?.label ?? embedded?.name ?? '').trim();
    if (categoryName && !categoryNamesSet.has(categoryName.toLowerCase())) {
      categoryNamesSet.set(categoryName.toLowerCase(), categoryName);
    }

    const mapped =
      normalizeCategorySlugOrName(catMeta?.slug ?? '') ??
      normalizeCategorySlugOrName(categoryName) ??
      normalizeCategorySlugOrName(embedded?.slug ?? '') ??
      normalizeCategorySlugOrName(rawCatId);

    if (mapped) {
      serviceCategoryIds.add(mapped);
      if (!resolvedCategory.categoryKnown) {
        resolvedCategory = { categoryId: mapped, categoryKnown: true };
      }
    }
  }

  const skills = Array.from(skillsSet.values());
  const categoryNames = Array.from(categoryNamesSet.values());
  const profession =
    categoryNames.length > 0
      ? categoryNames.join(' · ')
      : skills[0] || 'Métier non précisé';

  return {
    profession,
    categoryId: resolvedCategory.categoryId,
    categoryKnown: resolvedCategory.categoryKnown,
    serviceCategoryIds: Array.from(serviceCategoryIds),
    skills,
  };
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
      .select(PROVIDER_PROFILE_SEARCH_SELECT_COLUMNS)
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

    // 1bis. Chargement des catégories actives depuis `public.categories` (non bloquant)
    const categoryMapById = new Map<string, RemoteCategoryOption>();
    try {
      const catTable = client.from('categories') as {
        select: (cols: string) => ChainableSelectQuery;
      };
      let catQ = catTable.select(CATEGORIES_PUBLIC_SELECT_COLUMNS);
      if (typeof catQ.eq === 'function') {
        catQ = catQ.eq('is_active', true);
      }
      const catRes = await catQ;
      if (!catRes.error && Array.isArray(catRes.data)) {
        for (const rawCat of catRes.data) {
          const cat = rawCat as Record<string, unknown>;
          if (cat.is_active === false) continue;
          const id = String(cat.id ?? '').trim();
          const label = String(cat.name ?? '').trim();
          const rawSlug = String(cat.slug ?? '').trim();
          const normalizedSlug =
            normalizeCategorySlugOrName(rawSlug) ??
            normalizeCategorySlugOrName(label) ??
            rawSlug;
          if (!id || !label) continue;
          categoryMapById.set(id, {
            id,
            slug: normalizedSlug || id,
            label,
          });
        }
      }
    } catch {
      warnings.push('categories : lecture indisponible.');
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
        const sRes = await sQuery
          .select(PROVIDER_SERVICES_PUBLIC_SELECT_COLUMNS)
          .eq('provider_id', userId);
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
        const mRes = await mQuery
          .select(PROVIDER_MEDIA_PUBLIC_SELECT_COLUMNS)
          .eq('provider_id', userId);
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
        const rStep = rQuery
          .select(REVIEWS_PUBLIC_SELECT_COLUMNS)
          .eq('provider_id', userId);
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
      let excludedByPublicProfile = false;
      try {
        const pQuery = client.from('public_profiles') as {
          select: (cols: string) => {
            eq: (col: string, val: string) => {
              maybeSingle: () => Promise<{ data: unknown; error: { message?: string } | null }>;
            };
          };
        };
        const pRes = await pQuery
          .select(PUBLIC_PROFILE_SELECT_COLUMNS)
          .eq('id', userId)
          .maybeSingle();
        if (pRes.error) {
          warnings.push(`public_profiles (${userId}) : ${pRes.error.message ?? 'vue indisponible'}`);
        } else if (!pRes.data || typeof pRes.data !== 'object') {
          // Si la vue répond sans erreur mais exclut l'utilisateur (ex: account_type = 'client'), ne jamais l'afficher
          excludedByPublicProfile = true;
        } else {
          profileObj = pRes.data as Record<string, unknown>;
          if (!isEligibleProviderAccountType(profileObj)) {
            excludedByPublicProfile = true;
          }
        }
      } catch {
        warnings.push(`public_profiles (${userId}) : vue indisponible.`);
      }

      if (excludedByPublicProfile) continue;

      const firstName = String(profileObj.first_name ?? '').trim();
      const lastName = String(profileObj.last_name ?? '').trim();
      const displayName = String(row.display_name ?? '').trim();
      const fullName = displayName || `${firstName} ${lastName}`.trim() || 'Prestataire';
      const initials = computeInitials(fullName);

      // Services actifs (si la colonne is_active est absente du schéma initial, ne pas exclure arbitrairement)
      const servicesArr = servicesRaw.filter((s) => s.is_active !== false);
      // Médias visibles et approuvés uniquement (jamais pending/rejected/hidden)
      const mediaArr = mediaRaw.filter(isPubliclyApprovedProviderMediaRow);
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
          const rawUrl = String(m.object_path ?? '');
          const resolved = await resolvePrivateMediaUrl(client, rawUrl);
          if (resolved.isUnavailable) {
            warnings.push(
              `Média privé indisponible (${String(m.id ?? idx)}) : ${resolved.reason ?? 'signing_failed'}.`,
            );
          }
          return {
            id: String(m.id ?? `real-${idx}`),
            title: String(m.caption ?? '').trim(),
            caption: String(m.caption ?? '').trim(),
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

      const business = resolveProviderBusinessInfo(servicesArr, categoryMapById);
      const yearsExperienceKnown =
        typeof row.years_experience === 'number' &&
        Number.isFinite(row.years_experience) &&
        row.years_experience >= 0;
      const availabilityKnown = typeof row.is_available_now === 'boolean';
      const commune =
        String(row.commune ?? '').trim() || String(profileObj.commune ?? '').trim();
      const quartier =
        String(row.neighborhood ?? '').trim() || String(profileObj.neighborhood ?? '').trim();
      const bio = typeof row.bio === 'string' ? row.bio.trim() : '';

      providers.push({
        id: userId,
        fullName,
        initials,
        accentShade: '#FF7A00',
        profession: business.profession,
        categoryId: business.categoryId,
        categoryKnown: business.categoryKnown,
        serviceCategoryIds: business.serviceCategoryIds,
        commune,
        quartier,
        rating: avgRating,
        hasRating,
        reviewCount: mappedReviews.length,
        basePriceFc: minPrice ?? 0,
        hasBasePrice: minPrice !== null,
        priceLabel: minPrice !== null ? `${minPrice.toLocaleString('fr-FR')} ${currency}` : 'Sur devis',
        isVerified: isVerificationBadgeValid(
          row.verification_badge_status,
          typeof row.verification_valid_until === 'string'
            ? row.verification_valid_until
            : null,
        ),
        isAvailableNow: availabilityKnown ? Boolean(row.is_available_now) : false,
        availabilityKnown,
        isRecommended: false,
        yearsExperience: yearsExperienceKnown ? (row.years_experience as number) : 0,
        yearsExperienceKnown,
        skills: business.skills,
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

// ============================================================================
// PHASE 2.4 — RECHERCHE DE VÉRITABLES PRESTATAIRES (PAGINÉE & FILTRÉE)
// ============================================================================

export const DEFAULT_SEARCH_PAGE_SIZE = 12;

export interface RemoteCategoryOption {
  id: string;
  slug: ServiceCategoryId | string;
  label: string;
}

export interface SearchProvidersOptions {
  page?: number;
  pageSize?: number;
}

export interface SearchProvidersResult {
  providers: DemoProvider[];
  totalCount: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
  isConfigured: boolean;
  error?: string;
  warnings: string[];
  categories: RemoteCategoryOption[];
}

export function isEligibleProviderAccountType(row: Record<string, unknown>): boolean {
  return String(row.account_type ?? '').trim().toLowerCase() === 'provider';
}

function stripAccentsLower(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function normalizeCategorySlugOrName(raw: unknown): ServiceCategoryId | null {
  if (typeof raw !== 'string') return null;
  const cleaned = stripAccentsLower(raw).replace(/[_\s]+/g, '-');
  if (!cleaned) return null;
  if (KNOWN_CATEGORY_IDS.has(cleaned as ServiceCategoryId)) {
    return cleaned as ServiceCategoryId;
  }
  if (cleaned.includes('plomb')) return 'plomberie';
  if (cleaned.includes('electr')) return 'electricite';
  if (cleaned.includes('mecan') || cleaned.includes('auto') || cleaned.includes('moto')) {
    return 'mecanique';
  }
  if (cleaned.includes('telephone') || cleaned.includes('gsm') || cleaned.includes('smart')) {
    return 'reparation-telephone';
  }
  if (cleaned.includes('informat') || cleaned.includes('pc') || cleaned.includes('reseau')) {
    return 'informatique';
  }
  if (cleaned.includes('menage') || cleaned.includes('nettoy') || cleaned.includes('entretien')) {
    return 'menage';
  }
  if (cleaned.includes('livraison') || cleaned.includes('cours')) return 'livraison';
  if (cleaned.includes('autre')) return 'autres';
  return null;
}

function mapProviderSearchError(rawMessage?: string): string {
  const msg = String(rawMessage ?? '').trim();
  const lower = msg.toLowerCase();
  if (!msg) {
    return 'Impossible de charger les prestataires depuis Supabase.';
  }
  if (lower.includes('network') || lower.includes('fetch') || lower.includes('timeout')) {
    return 'Problème de connexion réseau. Vérifiez votre accès internet et réessayez.';
  }
  if (lower.includes('permission denied') || lower.includes('rls') || lower.includes('policy')) {
    return 'Accès refusé lors de la lecture des prestataires autorisés.';
  }
  if (lower.includes('jwt') || lower.includes('expired')) {
    return 'Votre session a expiré. Reconnectez-vous puis réessayez.';
  }
  return msg;
}

type QueryResponse = {
  data: unknown;
  error: { message?: string } | null;
  count?: number | null;
};

interface ChainableSelectQuery extends PromiseLike<QueryResponse> {
  eq?: (col: string, val: unknown) => ChainableSelectQuery;
  in?: (col: string, vals: readonly unknown[]) => ChainableSelectQuery;
  gte?: (col: string, val: unknown) => ChainableSelectQuery;
  lte?: (col: string, val: unknown) => ChainableSelectQuery;
  order?: (col: string, opts?: { ascending?: boolean }) => ChainableSelectQuery;
  range?: (from: number, to: number) => ChainableSelectQuery;
}

function buildProviderFromRecords(input: {
  userId: string;
  row: Record<string, unknown>;
  profileObj: Record<string, unknown>;
  servicesRaw: Record<string, unknown>[];
  serviceAreasRaw: Record<string, unknown>[];
  reviewsRaw: Record<string, unknown>[];
  realisationGallery: RealisationMediaItem[];
  categoryMapById: ReadonlyMap<string, RemoteCategoryOption>;
}): DemoProvider {
  const {
    userId,
    row,
    profileObj,
    servicesRaw,
    serviceAreasRaw,
    reviewsRaw,
    realisationGallery,
    categoryMapById,
  } = input;

  const firstName = String(profileObj.first_name ?? '').trim();
  const lastName = String(profileObj.last_name ?? '').trim();
  const personFullName = [firstName, lastName].filter(Boolean).join(' ').trim();
  const displayName = String(row.display_name ?? '').trim();
  const fullName = displayName || personFullName || 'Prestataire';
  const initials = computeInitials(fullName);

  const servicesArr = servicesRaw.filter((s) => s.is_active !== false);
  const reviewsArr = reviewsRaw.filter(
    (r) => String(r.status ?? '').trim().toLowerCase() === 'published',
  );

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

  // Résolution des catégories, du métier et des services depuis provider_services + categories
  const business = resolveProviderBusinessInfo(servicesArr, categoryMapById);

  const yearsExperienceKnown =
    typeof row.years_experience === 'number' &&
    Number.isFinite(row.years_experience) &&
    row.years_experience >= 0;
  const availabilityKnown = typeof row.is_available_now === 'boolean';
  const primaryCommune =
    String(row.commune ?? '').trim() || String(profileObj.commune ?? '').trim();
  const quartier =
    String(row.neighborhood ?? '').trim() || String(profileObj.neighborhood ?? '').trim();

  const coveredCommunesSet = new Map<string, string>();
  if (primaryCommune) {
    coveredCommunesSet.set(primaryCommune.toLowerCase(), primaryCommune);
  }
  for (const area of serviceAreasRaw) {
    const c = String(area.commune ?? '').trim();
    if (c && !coveredCommunesSet.has(c.toLowerCase())) {
      coveredCommunesSet.set(c.toLowerCase(), c);
    }
  }
  const coveredCommunes = Array.from(coveredCommunesSet.values());

  const bio = typeof row.bio === 'string' ? row.bio.trim() : '';

  return {
    id: userId,
    fullName,
    searchablePersonName: personFullName || undefined,
    initials,
    accentShade: '#FF7A00',
    profession: business.profession,
    categoryId: business.categoryId,
    categoryKnown: business.categoryKnown,
    serviceCategoryIds: business.serviceCategoryIds,
    commune: primaryCommune,
    coveredCommunes,
    quartier,
    rating: avgRating,
    hasRating,
    reviewCount: mappedReviews.length,
    basePriceFc: minPrice ?? 0,
    hasBasePrice: minPrice !== null,
    priceLabel:
      minPrice !== null ? `${minPrice.toLocaleString('fr-FR')} ${currency}` : 'Sur devis',
    isVerified: isVerificationBadgeValid(
      row.verification_badge_status,
      typeof row.verification_valid_until === 'string'
        ? row.verification_valid_until
        : null,
    ),
    isAvailableNow: availabilityKnown ? Boolean(row.is_available_now) : false,
    availabilityKnown,
    isRecommended: false,
    yearsExperience: yearsExperienceKnown ? (row.years_experience as number) : 0,
    yearsExperienceKnown,
    skills: business.skills,
    bio,
    shortDescription: bio,
    portfolioPlaceholders,
    videoDemoTitle: '',
    avatarMediaUrl: avatarUrl,
    realisationGallery,
    interventionZone: coveredCommunes.join(', ') || primaryCommune,
    availabilitySchedule: '',
    demoReviews: mappedReviews,
    isDemo: false,
  };
}

/**
 * Recherche stricte, filtrée et paginée des véritables prestataires SUNGA.
 * Règles métier & sécurité :
 * - N'interroge JAMAIS `public.profiles` (utilise uniquement `public.public_profiles`).
 * - Exige `account_type === 'provider'` sur `public_profiles` ET `account_status IN ('approved', 'active')` + `is_visible === true` sur `provider_profiles`.
 * - Exclut strictement clients, utilisateurs ordinaires, prestataires `pending`, `suspended`/`disabled`, profils non visibles et données fictives.
 * - N'invente aucune donnée (note, tarif, expérience, disponibilité) et ne bascule jamais vers `DEMO_PROVIDERS` en cas d'erreur.
 */
export async function searchProvidersWithClient(
  client: ProviderQueryClient,
  filters: import('../utils/sungaLogic').ProviderSearchFilters,
  options: SearchProvidersOptions = {},
): Promise<SearchProvidersResult> {
  const page = Math.max(1, Math.floor(options.page ?? 1));
  const pageSize = Math.max(1, Math.min(50, Math.floor(options.pageSize ?? DEFAULT_SEARCH_PAGE_SIZE)));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const warnings: string[] = [];
  const categories: RemoteCategoryOption[] = [];
  const categoryMapById = new Map<string, RemoteCategoryOption>();

  try {
    // 1. Chargement des catégories actives (non bloquant)
    try {
      const catTable = client.from('categories') as {
        select: (cols: string) => ChainableSelectQuery;
      };
      let catQ = catTable.select(CATEGORIES_PUBLIC_SELECT_COLUMNS);
      if (typeof catQ.eq === 'function') {
        catQ = catQ.eq('is_active', true);
      }
      if (typeof catQ.order === 'function') {
        catQ = catQ.order('name', { ascending: true });
      }
      const catRes = await catQ;
      if (!catRes.error && Array.isArray(catRes.data)) {
        for (const rawCat of catRes.data) {
          const cat = rawCat as Record<string, unknown>;
          if (cat.is_active === false) continue;
          const id = String(cat.id ?? '').trim();
          const label = String(cat.name ?? '').trim();
          const rawSlug = String(cat.slug ?? '').trim();
          const normalizedSlug =
            normalizeCategorySlugOrName(rawSlug) ??
            normalizeCategorySlugOrName(label) ??
            rawSlug;
          if (!id || !label) continue;
          const option: RemoteCategoryOption = {
            id,
            slug: normalizedSlug || id,
            label,
          };
          categories.push(option);
          categoryMapById.set(id, option);
        }
      }
    } catch {
      warnings.push('categories : lecture indisponible.');
    }

    // 2. Lecture stricte de `public_profiles` avec filtrage `account_type = 'provider'`
    const pubTable = client.from('public_profiles') as {
      select: (cols: string) => ChainableSelectQuery;
    };
    let pubQ = pubTable.select(PUBLIC_PROFILE_SELECT_COLUMNS);
    if (typeof pubQ.eq === 'function') {
      pubQ = pubQ.eq('account_type', 'provider');
    }
    const pubRes = await pubQ;
    if (pubRes.error) {
      return {
        providers: [],
        totalCount: 0,
        page,
        pageSize,
        hasMore: false,
        isConfigured: true,
        error: mapProviderSearchError(pubRes.error.message),
        warnings,
        categories,
      };
    }

    const publicProfileById = new Map<string, Record<string, unknown>>();
    if (Array.isArray(pubRes.data)) {
      for (const rawPub of pubRes.data) {
        const pub = rawPub as Record<string, unknown>;
        if (!isEligibleProviderAccountType(pub)) continue;
        const id = String(pub.id ?? '').trim();
        if (!id) continue;
        publicProfileById.set(id, pub);
      }
    }

    if (publicProfileById.size === 0) {
      return {
        providers: [],
        totalCount: 0,
        page,
        pageSize,
        hasMore: false,
        isConfigured: true,
        warnings,
        categories,
      };
    }

    const candidateUserIds = Array.from(publicProfileById.keys());
    const minPriceFilter = filters.minPriceFc.trim() ? Number(filters.minPriceFc) : null;
    const maxPriceFilter = filters.maxPriceFc.trim() ? Number(filters.maxPriceFc) : null;
    const validMinPrice =
      minPriceFilter !== null && Number.isFinite(minPriceFilter) ? minPriceFilter : null;
    const validMaxPrice =
      maxPriceFilter !== null && Number.isFinite(maxPriceFilter) ? maxPriceFilter : null;

    const hasQueryText = filters.query.trim().length > 0;
    const hasCategoryFilter = filters.categoryId !== 'all';
    const hasCommuneFilter = filters.commune.trim().length > 0;
    const hasQuartierFilter = filters.quartier.trim().length > 0;
    const hasRatingFilter = filters.minRating > 0;
    const hasAvailableFilter = filters.availableOnly;
    const requiresCrossTableFilterOrSort =
      hasQueryText ||
      hasCategoryFilter ||
      hasCommuneFilter ||
      hasQuartierFilter ||
      hasRatingFilter ||
      hasAvailableFilter ||
      filters.sortBy === 'rating' ||
      filters.sortBy === 'nearest';

    // 3. Requête sur `provider_profiles` avec sélection explicite de colonnes et filtres serveur stricts
    const ppTable = client.from('provider_profiles') as {
      select: (cols: string, opts?: { count?: 'exact' }) => ChainableSelectQuery;
    };
    let ppQ = ppTable.select(PROVIDER_PROFILE_SEARCH_SELECT_COLUMNS, { count: 'exact' });
    if (typeof ppQ.in === 'function') {
      ppQ = ppQ.in('account_status', ELIGIBLE_PROVIDER_ACCOUNT_STATUSES);
    }
    if (typeof ppQ.eq === 'function') {
      ppQ = ppQ.eq('is_visible', true);
    }
    if (typeof ppQ.in === 'function') {
      ppQ = ppQ.in('user_id', candidateUserIds);
    }
    if (filters.verifiedOnly && typeof ppQ.eq === 'function') {
      ppQ = ppQ.eq('verification_badge_status', 'verified');
    }
    if (validMinPrice !== null && typeof ppQ.gte === 'function') {
      ppQ = ppQ.gte('min_price', validMinPrice);
    }
    if (validMaxPrice !== null && typeof ppQ.lte === 'function') {
      ppQ = ppQ.lte('min_price', validMaxPrice);
    }
    if (filters.sortBy === 'price_asc' && typeof ppQ.order === 'function') {
      ppQ = ppQ.order('min_price', { ascending: true });
    } else if (typeof ppQ.order === 'function') {
      ppQ = ppQ.order('created_at', { ascending: false });
    }
    if (!requiresCrossTableFilterOrSort && typeof ppQ.range === 'function') {
      ppQ = ppQ.range(from, to);
    }

    const ppRes = await ppQ;
    if (ppRes.error) {
      return {
        providers: [],
        totalCount: 0,
        page,
        pageSize,
        hasMore: false,
        isConfigured: true,
        error: mapProviderSearchError(ppRes.error.message),
        warnings,
        categories,
      };
    }

    const rawProviderRows = Array.isArray(ppRes.data)
      ? (ppRes.data as Record<string, unknown>[])
      : [];

    // Double verrou de sécurité : rejeter tout compte non prestataire, pending, suspended, disabled ou invisible
    const eligibleRows = rawProviderRows.filter((row) => {
      if (!isEligiblePublicProvider(row)) return false;
      const uid = String(row.user_id ?? '').trim();
      if (!uid) return false;
      const pub = publicProfileById.get(uid);
      if (!pub || !isEligibleProviderAccountType(pub)) return false;
      if (filters.verifiedOnly) {
        if (
          !isVerificationBadgeValid(
            row.verification_badge_status,
            typeof row.verification_valid_until === 'string'
              ? row.verification_valid_until
              : null,
          )
        ) {
          return false;
        }
      }
      if (validMinPrice !== null) {
        if (typeof row.min_price !== 'number' || row.min_price < validMinPrice) return false;
      }
      if (validMaxPrice !== null) {
        if (typeof row.min_price !== 'number' || row.min_price > validMaxPrice) return false;
      }
      return true;
    });

    if (eligibleRows.length === 0) {
      return {
        providers: [],
        totalCount: 0,
        page,
        pageSize,
        hasMore: false,
        isConfigured: true,
        warnings,
        categories,
      };
    }

    // 4. Si aucune contrainte inter-table n'empêche la pagination directe,
    // on pagine immédiatement et on ne charge services/zones/avis/médias que pour la page courante.
    const candidateRowsForDetails = requiresCrossTableFilterOrSort
      ? eligibleRows
      : eligibleRows.length > pageSize
        ? eligibleRows.slice(from, to + 1)
        : eligibleRows;

    const detailIds = candidateRowsForDetails
      .map((r) => String(r.user_id ?? '').trim())
      .filter(Boolean);

    const servicesByProvider = new Map<string, Record<string, unknown>[]>();
    const areasByProvider = new Map<string, Record<string, unknown>[]>();
    const reviewsByProvider = new Map<string, Record<string, unknown>[]>();
    const mediaByProvider = new Map<string, Record<string, unknown>[]>();

    const fetchServicesBulk = async () => {
      try {
        const sTable = client.from('provider_services') as {
          select: (cols: string) => ChainableSelectQuery;
        };
        let sQ = sTable.select(PROVIDER_SERVICES_PUBLIC_SELECT_COLUMNS);
        if (typeof sQ.in === 'function') {
          sQ = sQ.in('provider_id', detailIds);
        }
        const sRes = await sQ;
        if (sRes.error) {
          warnings.push(`provider_services : ${sRes.error.message ?? 'erreur de lecture'}`);
        } else if (Array.isArray(sRes.data)) {
          for (const item of sRes.data as Record<string, unknown>[]) {
            const pid = String(item.provider_id ?? '').trim();
            if (!pid) continue;
            const list = servicesByProvider.get(pid) ?? [];
            list.push(item);
            servicesByProvider.set(pid, list);
          }
        }
      } catch {
        warnings.push('provider_services : échec de lecture.');
      }
    };

    const fetchAreasBulk = async () => {
      try {
        const aTable = client.from('service_areas') as {
          select: (cols: string) => ChainableSelectQuery;
        };
        let aQ = aTable.select(SERVICE_AREAS_PUBLIC_SELECT_COLUMNS);
        if (typeof aQ.in === 'function') {
          aQ = aQ.in('provider_id', detailIds);
        }
        const aRes = await aQ;
        if (aRes.error) {
          warnings.push(`service_areas : ${aRes.error.message ?? 'erreur de lecture'}`);
        } else if (Array.isArray(aRes.data)) {
          for (const item of aRes.data as Record<string, unknown>[]) {
            const pid = String(item.provider_id ?? '').trim();
            if (!pid) continue;
            const list = areasByProvider.get(pid) ?? [];
            list.push(item);
            areasByProvider.set(pid, list);
          }
        }
      } catch {
        warnings.push('service_areas : échec de lecture.');
      }
    };

    const fetchReviewsBulk = async () => {
      try {
        const rTable = client.from('reviews') as {
          select: (cols: string) => ChainableSelectQuery;
        };
        let rQ = rTable.select(REVIEWS_PUBLIC_SELECT_COLUMNS);
        if (typeof rQ.in === 'function') {
          rQ = rQ.in('provider_id', detailIds);
        }
        if (typeof rQ.eq === 'function') {
          rQ = rQ.eq('status', 'published');
        }
        const rRes = await rQ;
        if (rRes.error) {
          warnings.push(`reviews : ${rRes.error.message ?? 'erreur de lecture'}`);
        } else if (Array.isArray(rRes.data)) {
          for (const item of rRes.data as Record<string, unknown>[]) {
            if (String(item.status ?? '').trim().toLowerCase() !== 'published') continue;
            const pid = String(item.provider_id ?? '').trim();
            if (!pid) continue;
            const list = reviewsByProvider.get(pid) ?? [];
            list.push(item);
            reviewsByProvider.set(pid, list);
          }
        }
      } catch {
        warnings.push('reviews : échec de lecture.');
      }
    };

    const fetchMediaBulk = async (targetIds: readonly string[]) => {
      if (targetIds.length === 0) return;
      try {
        const mTable = client.from('provider_media') as {
          select: (cols: string) => ChainableSelectQuery;
        };
        let mQ = mTable.select(PROVIDER_MEDIA_PUBLIC_SELECT_COLUMNS);
        if (typeof mQ.in === 'function') {
          mQ = mQ.in('provider_id', targetIds);
        }
        if (typeof mQ.eq === 'function') {
          mQ = mQ.eq('is_visible', true);
        }
        const mRes = await mQ;
        if (mRes.error) {
          warnings.push(`provider_media : ${mRes.error.message ?? 'erreur de lecture'}`);
        } else if (Array.isArray(mRes.data)) {
          for (const item of mRes.data as Record<string, unknown>[]) {
            if (!isPubliclyApprovedProviderMediaRow(item)) continue;
            const pid = String(item.provider_id ?? '').trim();
            if (!pid) continue;
            const list = mediaByProvider.get(pid) ?? [];
            list.push(item);
            mediaByProvider.set(pid, list);
          }
        }
      } catch {
        warnings.push('provider_media : échec de lecture.');
      }
    };

    if (requiresCrossTableFilterOrSort) {
      await Promise.all([fetchServicesBulk(), fetchAreasBulk(), fetchReviewsBulk()]);
    } else {
      await Promise.all([
        fetchServicesBulk(),
        fetchAreasBulk(),
        fetchReviewsBulk(),
        fetchMediaBulk(detailIds),
      ]);
    }

    const builtProviders = candidateRowsForDetails.map((row) => {
      const uid = String(row.user_id ?? '').trim();
      return buildProviderFromRecords({
        userId: uid,
        row,
        profileObj: publicProfileById.get(uid) ?? {},
        servicesRaw: servicesByProvider.get(uid) ?? [],
        serviceAreasRaw: areasByProvider.get(uid) ?? [],
        reviewsRaw: reviewsByProvider.get(uid) ?? [],
        realisationGallery: [],
        categoryMapById,
      });
    });

    let finalPageProviders: DemoProvider[];
    let totalCount: number;
    let hasMore: boolean;

    if (requiresCrossTableFilterOrSort) {
      const q = stripAccentsLower(filters.query);
      const qQuartier = stripAccentsLower(filters.quartier);
      const targetCommune = stripAccentsLower(filters.commune);
      const targetCategory = filters.categoryId;

      const filtered = builtProviders.filter((p) => {
        if (targetCategory !== 'all') {
          const matchesPrimary = p.categoryId === targetCategory;
          const matchesService = Boolean(p.serviceCategoryIds?.includes(targetCategory));
          if (!matchesPrimary && !matchesService) return false;
        }
        if (targetCommune) {
          const matchesPrimaryCommune = stripAccentsLower(p.commune) === targetCommune;
          const matchesArea = Boolean(
            p.coveredCommunes?.some((c) => stripAccentsLower(c) === targetCommune),
          );
          if (!matchesPrimaryCommune && !matchesArea) return false;
        }
        if (qQuartier && !stripAccentsLower(p.quartier).includes(qQuartier)) {
          return false;
        }
        if (validMinPrice !== null && (!p.hasBasePrice || p.basePriceFc < validMinPrice)) {
          return false;
        }
        if (validMaxPrice !== null && (!p.hasBasePrice || p.basePriceFc > validMaxPrice)) {
          return false;
        }
        if (hasRatingFilter && (!p.hasRating || p.rating < filters.minRating)) {
          return false;
        }
        if (filters.verifiedOnly && !p.isVerified) {
          return false;
        }
        if (hasAvailableFilter && !p.isAvailableNow) {
          return false;
        }
        if (q) {
          const haystack = stripAccentsLower(
            `${p.fullName} ${p.searchablePersonName ?? ''} ${p.profession} ${p.commune} ${(p.coveredCommunes ?? []).join(' ')} ${p.quartier} ${p.skills.join(' ')}`,
          );
          if (!haystack.includes(q)) return false;
        }
        return true;
      });

      const userCommuneLower = stripAccentsLower(filters.userCommune ?? '');
      const sorted = [...filtered].sort((a, b) => {
        switch (filters.sortBy) {
          case 'rating':
            return b.rating - a.rating || b.reviewCount - a.reviewCount;
          case 'price_asc': {
            if (a.hasBasePrice !== b.hasBasePrice) {
              return a.hasBasePrice ? -1 : 1;
            }
            return a.basePriceFc - b.basePriceFc || b.rating - a.rating;
          }
          case 'nearest': {
            const aMatch =
              userCommuneLower &&
              (stripAccentsLower(a.commune) === userCommuneLower ||
                a.coveredCommunes?.some((c) => stripAccentsLower(c) === userCommuneLower))
                ? 1
                : 0;
            const bMatch =
              userCommuneLower &&
              (stripAccentsLower(b.commune) === userCommuneLower ||
                b.coveredCommunes?.some((c) => stripAccentsLower(c) === userCommuneLower))
                ? 1
                : 0;
            if (aMatch !== bMatch) return bMatch - aMatch;
            return Number(b.isAvailableNow) - Number(a.isAvailableNow) || b.rating - a.rating;
          }
          case 'relevance':
          default: {
            const scoreA = (a.isVerified ? 2 : 0) + a.rating * 0.5 + Math.min(a.reviewCount, 5) * 0.1;
            const scoreB = (b.isVerified ? 2 : 0) + b.rating * 0.5 + Math.min(b.reviewCount, 5) * 0.1;
            return scoreB - scoreA;
          }
        }
      });

      totalCount = sorted.length;
      finalPageProviders = sorted.slice(from, to + 1);
      hasMore = to + 1 < totalCount;

      // Ne signer les médias privés que pour la page effectivement retournée
      await fetchMediaBulk(finalPageProviders.map((p) => p.id));
    } else {
      finalPageProviders =
        filters.sortBy === 'price_asc'
          ? [...builtProviders].sort((a, b) => {
              if (a.hasBasePrice !== b.hasBasePrice) return a.hasBasePrice ? -1 : 1;
              return a.basePriceFc - b.basePriceFc;
            })
          : [...builtProviders].sort((a, b) => {
              const scoreA = (a.isVerified ? 2 : 0) + a.rating * 0.5;
              const scoreB = (b.isVerified ? 2 : 0) + b.rating * 0.5;
              return scoreB - scoreA;
            });

      const remoteCount =
        typeof ppRes.count === 'number' && Number.isFinite(ppRes.count) ? ppRes.count : null;
      if (remoteCount !== null && rawProviderRows.length === eligibleRows.length) {
        totalCount = remoteCount;
        hasMore = to + 1 < remoteCount;
      } else {
        totalCount = Math.max(eligibleRows.length, from + finalPageProviders.length);
        hasMore = eligibleRows.length > to + 1 || finalPageProviders.length === pageSize && eligibleRows.length === pageSize && remoteCount !== null && to + 1 < remoteCount;
      }
    }

    // Résolution signée des médias privés pour la page finale
    const providersWithMedia: DemoProvider[] = await Promise.all(
      finalPageProviders.map(async (prov) => {
        const mediaArr = mediaByProvider.get(prov.id) ?? [];
        if (mediaArr.length === 0) return prov;
        const realisationGallery: RealisationMediaItem[] = await Promise.all(
          mediaArr.map(async (m, idx) => {
            const rawUrl = String(m.object_path ?? '');
            const resolved = await resolvePrivateMediaUrl(client, rawUrl);
            if (resolved.isUnavailable) {
              warnings.push(
                `Média privé indisponible (${String(m.id ?? idx)}) : ${resolved.reason ?? 'signing_failed'}.`,
              );
            }
            return {
              id: String(m.id ?? `real-${idx}`),
              title: String(m.caption ?? '').trim(),
              caption: String(m.caption ?? '').trim(),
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
        return {
          ...prov,
          realisationGallery,
          portfolioPlaceholders,
        };
      }),
    );

    return {
      providers: providersWithMedia,
      totalCount,
      page,
      pageSize,
      hasMore,
      isConfigured: true,
      warnings,
      categories,
    };
  } catch (err) {
    return {
      providers: [],
      totalCount: 0,
      page,
      pageSize,
      hasMore: false,
      isConfigured: true,
      error: mapProviderSearchError(
        err instanceof Error ? err.message : undefined,
      ),
      warnings,
      categories,
    };
  }
}

export async function searchProvidersResult(
  filters: import('../utils/sungaLogic').ProviderSearchFilters,
  options: SearchProvidersOptions = {},
): Promise<SearchProvidersResult> {
  const page = Math.max(1, Math.floor(options.page ?? 1));
  const pageSize = Math.max(
    1,
    Math.min(50, Math.floor(options.pageSize ?? DEFAULT_SEARCH_PAGE_SIZE)),
  );
  if (!isSupabaseConfigured()) {
    return {
      providers: [],
      totalCount: 0,
      page,
      pageSize,
      hasMore: false,
      isConfigured: false,
      warnings: [],
      categories: [],
    };
  }
  const client = getSupabaseClient();
  if (!client) {
    return {
      providers: [],
      totalCount: 0,
      page,
      pageSize,
      hasMore: false,
      isConfigured: false,
      error: 'Client Supabase indisponible.',
      warnings: [],
      categories: [],
    };
  }
  return searchProvidersWithClient(
    client as unknown as ProviderQueryClient,
    filters,
    { page, pageSize },
  );
}

/**
 * Charge un prestataire public unique par son identifiant réel (`user_id`),
 * en respectant strictement `public_profiles`, `provider_profiles` et la signature privée des médias.
 * Ne se replie jamais vers `DEMO_PROVIDERS`.
 */
export async function fetchPublicProviderById(
  providerId: string,
): Promise<{ provider: DemoProvider | null; error?: string }> {
  const cleanId = providerId.trim();
  if (!cleanId) {
    return { provider: null, error: 'Identifiant prestataire manquant.' };
  }
  if (!isSupabaseConfigured()) {
    return { provider: null, error: 'Configuration Supabase requise.' };
  }
  const client = getSupabaseClient();
  if (!client) {
    return { provider: null, error: 'Client Supabase indisponible.' };
  }

  try {
    const [pubRes, ppRes, servicesRes, areasRes, reviewsRes, mediaRes, catRes] =
      await Promise.all([
        client
          .from('public_profiles')
          .select(PUBLIC_PROFILE_SELECT_COLUMNS)
          .eq('id', cleanId)
          .maybeSingle(),
        client
          .from('provider_profiles')
          .select(PROVIDER_PROFILE_SEARCH_SELECT_COLUMNS)
          .eq('user_id', cleanId)
          .maybeSingle(),
        client
          .from('provider_services')
          .select(PROVIDER_SERVICES_PUBLIC_SELECT_COLUMNS)
          .eq('provider_id', cleanId),
        client
          .from('service_areas')
          .select(SERVICE_AREAS_PUBLIC_SELECT_COLUMNS)
          .eq('provider_id', cleanId),
        client
          .from('reviews')
          .select(REVIEWS_PUBLIC_SELECT_COLUMNS)
          .eq('provider_id', cleanId)
          .eq('status', 'published'),
        client
          .from('provider_media')
          .select(PROVIDER_MEDIA_PUBLIC_SELECT_COLUMNS)
          .eq('provider_id', cleanId)
          .eq('is_visible', true),
        client
          .from('categories')
          .select(CATEGORIES_PUBLIC_SELECT_COLUMNS)
          .eq('is_active', true),
      ]);

    if (ppRes.error || !ppRes.data) {
      return {
        provider: null,
        error: ppRes.error?.message || 'Profil prestataire introuvable.',
      };
    }

    const row = ppRes.data as unknown as Record<string, unknown>;
    if (!isEligiblePublicProvider(row)) {
      return {
        provider: null,
        error: 'Ce profil prestataire n’est pas accessible publiquement.',
      };
    }

    const profileObj = (pubRes.data ?? {}) as unknown as Record<string, unknown>;
    if (pubRes.data && !isEligibleProviderAccountType(profileObj)) {
      return {
        provider: null,
        error: 'Ce compte n’est pas un prestataire.',
      };
    }

    const categoryMapById = new Map<string, RemoteCategoryOption>();
    if (!catRes.error && Array.isArray(catRes.data)) {
      for (const rawCat of catRes.data) {
        const cat = rawCat as Record<string, unknown>;
        if (cat.is_active === false) continue;
        const id = String(cat.id ?? '').trim();
        const label = String(cat.name ?? '').trim();
        const rawSlug = String(cat.slug ?? '').trim();
        if (!id || !label) continue;
        categoryMapById.set(id, {
          id,
          slug: normalizeCategorySlugOrName(rawSlug) ?? normalizeCategorySlugOrName(label) ?? rawSlug,
          label,
        });
      }
    }

    const mediaRaw = (
      (!mediaRes.error && Array.isArray(mediaRes.data) ? mediaRes.data : []) as unknown as Record<string, unknown>[]
    ).filter(isPubliclyApprovedProviderMediaRow);

    const realisationGallery: RealisationMediaItem[] = await Promise.all(
      mediaRaw.map(async (m, idx) => {
        const rawUrl = String(m.object_path ?? '');
        const resolved = await resolvePrivateMediaUrl(
          client as unknown as ProviderQueryClient,
          rawUrl,
        );
        return {
          id: String(m.id ?? `real-${idx}`),
          title: String(m.caption ?? '').trim(),
          caption: String(m.caption ?? '').trim(),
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

    const provider = buildProviderFromRecords({
      userId: cleanId,
      row,
      profileObj,
      servicesRaw: (Array.isArray(servicesRes.data) ? servicesRes.data : []) as unknown as Record<string, unknown>[],
      serviceAreasRaw: (Array.isArray(areasRes.data) ? areasRes.data : []) as unknown as Record<string, unknown>[],
      reviewsRaw: (Array.isArray(reviewsRes.data) ? reviewsRes.data : []) as unknown as Record<string, unknown>[],
      realisationGallery,
      categoryMapById,
    });

    return { provider };
  } catch (err) {
    return {
      provider: null,
      error: err instanceof Error ? err.message : 'Erreur lors du chargement du prestataire.',
    };
  }
}

