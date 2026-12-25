import { UserProfileState } from '../../data/sungaMockData';
import { MissionRecord } from '../../missions/missionTypes';
import {
  formatProviderServicePrice,
  normalizeProviderServiceCurrency,
  parseNullableNumericPrice,
  PROVIDER_SERVICES_PUBLIC_SELECT_COLUMNS,
  ProviderServiceCurrency,
} from '../../services/providerService';
import {
  fetchActiveCategories,
  SupabaseCategoryOption,
} from '../../services/registrationService';
import {
  mapS1AbsenceSettingsRow,
  S1_ABSENCE_SETTINGS_SELECT_COLUMNS,
  saveAbsenceSettings,
} from '../../services/sungaOneService';
import { getSupabaseClient, isSupabaseConfigured } from '../../services/supabaseClient';
import { S1AbsenceSettingsRecord } from '../../utils/sungaOneRules';
import {
  AuthoritativeSpaceRole,
  canManageProviderTools,
} from '../shared/roleAccess';

export interface ProviderServiceItem {
  id: string;
  providerId: string;
  categoryId: string;
  categoryName: string;
  title: string;
  description: string;
  priceFrom: number | null;
  priceTo: number | null;
  currency: ProviderServiceCurrency;
  priceLabel: string;
  /** État catalogue `provider_services.is_active` (distinct de la disponibilité du prestataire). */
  isActive: boolean;
  createdAt: string;
  source: 'supabase' | 'local';
}

export interface ProviderAreaItem {
  id: string;
  commune: string;
  source: 'supabase' | 'local';
}

export interface ProviderWorkspaceData {
  services: ProviderServiceItem[];
  areas: ProviderAreaItem[];
  categories: readonly SupabaseCategoryOption[];
  absenceSettings: S1AbsenceSettingsRecord;
  isRemote: boolean;
  warnings: string[];
}

export interface ProviderEarningsSummary {
  completedCount: number;
  inProgressCount: number;
  incomingRequestsCount: number;
  totalCompletedFc: number;
  totalCompletedUsd: number;
  completedMissions: MissionRecord[];
}

export interface ProviderWorkspaceQueryClient {
  from: (table: string) => unknown;
}

const EMPTY_ABSENCE_SETTINGS: S1AbsenceSettingsRecord = {
  enabled: false,
  message: '',
  scheduleStart: null,
  scheduleEnd: null,
  availableFrom: null,
  availableUntil: null,
  updatedAt: null,
};

function assertProviderPermission(role: AuthoritativeSpaceRole | null): {
  allowed: boolean;
  error?: string;
} {
  if (!canManageProviderTools(role)) {
    return {
      allowed: false,
      error: 'Action strictement réservée aux comptes Prestataire authentifiés.',
    };
  }
  return { allowed: true };
}

function validateServicePriceRange(
  priceFrom: number | null,
  priceTo: number | null,
): string | null {
  if (priceFrom !== null && (!Number.isFinite(priceFrom) || priceFrom < 0)) {
    return 'Le tarif minimum doit être un nombre positif ou nul.';
  }
  if (priceTo !== null && (!Number.isFinite(priceTo) || priceTo < 0)) {
    return 'Le tarif maximum doit être un nombre positif ou nul.';
  }
  if (priceFrom !== null && priceTo !== null && priceTo < priceFrom) {
    return 'Le tarif maximum doit être supérieur ou égal au tarif minimum.';
  }
  return null;
}

export function mapProviderServiceRow(
  row: Record<string, unknown>,
  fallbackProviderId: string,
  categoryNameResolver: (categoryId: string) => string,
): ProviderServiceItem {
  const catId = String(row.category_id ?? '');
  const priceFrom = parseNullableNumericPrice(row.price_from);
  const priceTo = parseNullableNumericPrice(row.price_to);
  const currency = normalizeProviderServiceCurrency(row.currency);
  return {
    id: String(row.id),
    providerId: String(row.provider_id ?? fallbackProviderId),
    categoryId: catId,
    categoryName: categoryNameResolver(catId),
    title: String(row.title ?? ''),
    description: String(row.description ?? ''),
    priceFrom,
    priceTo,
    currency,
    priceLabel: formatProviderServicePrice(priceFrom, priceTo, currency),
    isActive: row.is_active !== false,
    createdAt: String(row.created_at ?? ''),
    source: 'supabase',
  };
}

export async function fetchProviderWorkspaceDataWithClient(params: {
  client: ProviderWorkspaceQueryClient;
  role: AuthoritativeSpaceRole | null;
  userId: string;
  categories?: readonly SupabaseCategoryOption[];
}): Promise<ProviderWorkspaceData> {
  const perm = assertProviderPermission(params.role);
  if (!perm.allowed) {
    return {
      services: [],
      areas: [],
      categories: [],
      absenceSettings: { ...EMPTY_ABSENCE_SETTINGS },
      isRemote: false,
      warnings: [perm.error ?? 'Accès non autorisé.'],
    };
  }

  const warnings: string[] = [];
  const categories = params.categories ?? [];
  const catNameById = new Map(categories.map((c) => [c.id, c.name]));

  const client = params.client as {
    from: (table: string) => {
      select: (cols: string) => {
        eq: (col: string, val: string) => {
          order: (col: string, opts: { ascending: boolean }) => Promise<{
            data: unknown;
            error: { message: string } | null;
          }>;
          maybeSingle: () => Promise<{
            data: unknown;
            error: { message: string } | null;
          }>;
        };
      };
    };
  };

  const [servicesRes, areasRes, absenceRes] = await Promise.all([
    client
      .from('provider_services')
      .select(PROVIDER_SERVICES_PUBLIC_SELECT_COLUMNS)
      .eq('provider_id', params.userId)
      .order('created_at', { ascending: false }),
    client
      .from('service_areas')
      .select('id, commune')
      .eq('provider_id', params.userId)
      .order('created_at', { ascending: true }),
    client
      .from('s1_absence_settings')
      .select(S1_ABSENCE_SETTINGS_SELECT_COLUMNS)
      .eq('user_id', params.userId)
      .maybeSingle(),
  ]);

  if (servicesRes.error) {
    warnings.push(`Services : ${servicesRes.error.message}`);
  }
  if (areasRes.error) {
    warnings.push(`Zones d'intervention : ${areasRes.error.message}`);
  }
  if (absenceRes.error) {
    warnings.push(`Disponibilités : ${absenceRes.error.message}`);
  }

  const services: ProviderServiceItem[] = Array.isArray(servicesRes.data)
    ? servicesRes.data.map((row) =>
        mapProviderServiceRow(
          row as Record<string, unknown>,
          params.userId,
          (catId) => catNameById.get(catId) ?? 'Prestation',
        ),
      )
    : [];

  const areas: ProviderAreaItem[] = Array.isArray(areasRes.data)
    ? areasRes.data.map((row) => {
        const r = row as Record<string, unknown>;
        return {
          id: String(r.id),
          commune: String(r.commune ?? ''),
          source: 'supabase',
        };
      })
    : [];

  const absData = absenceRes.data as Record<string, unknown> | null;
  const absenceSettings: S1AbsenceSettingsRecord = absData
    ? mapS1AbsenceSettingsRow(absData)
    : { ...EMPTY_ABSENCE_SETTINGS };

  return {
    services,
    areas,
    categories,
    absenceSettings,
    isRemote: true,
    warnings,
  };
}

export async function fetchProviderWorkspaceData(params: {
  role: AuthoritativeSpaceRole | null;
  profile: UserProfileState;
}): Promise<ProviderWorkspaceData> {
  const perm = assertProviderPermission(params.role);
  if (!perm.allowed) {
    return {
      services: [],
      areas: [],
      categories: [],
      absenceSettings: { ...EMPTY_ABSENCE_SETTINGS },
      isRemote: false,
      warnings: [perm.error ?? 'Accès non autorisé.'],
    };
  }

  const catRes = await fetchActiveCategories();
  const categories = catRes.categories;

  const client = isSupabaseConfigured() ? getSupabaseClient() : null;
  const userId = params.profile.authUserId;
  const isUuidUser =
    typeof userId === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      userId.trim(),
    );

  if (!client || !userId || !isUuidUser) {
    const localServices: ProviderServiceItem[] = (
      params.profile.providerDetails.publishedServices ?? []
    ).map((s) => {
      const parsedSingle = parseNullableNumericPrice(s.price);
      const currency: ProviderServiceCurrency = String(s.price ?? '')
        .toUpperCase()
        .includes('USD')
        ? 'USD'
        : 'CDF';
      return {
        id: s.id,
        providerId: userId ?? 'local-provider',
        categoryId: '',
        categoryName: s.category,
        title: s.title,
        description: s.description,
        priceFrom: parsedSingle,
        priceTo: parsedSingle,
        currency,
        priceLabel:
          parsedSingle !== null
            ? formatProviderServicePrice(parsedSingle, parsedSingle, currency)
            : s.price.trim() || 'Prix non renseigné',
        isActive: true,
        createdAt: s.date,
        source: 'local',
      };
    });

    const localAreas: ProviderAreaItem[] = params.profile.providerDetails.interventionZone
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean)
      .map((commune, idx) => ({
        id: `local-area-${idx}`,
        commune,
        source: 'local',
      }));

    return {
      services: localServices,
      areas: localAreas,
      categories,
      absenceSettings: { ...EMPTY_ABSENCE_SETTINGS },
      isRemote: false,
      warnings: [],
    };
  }

  return fetchProviderWorkspaceDataWithClient({
    client: client as unknown as ProviderWorkspaceQueryClient,
    role: params.role,
    userId,
    categories,
  });
}

export async function createProviderServiceItemWithClient(params: {
  client: ProviderWorkspaceQueryClient;
  role: AuthoritativeSpaceRole | null;
  providerId: string;
  categoryId: string;
  categoryName: string;
  title: string;
  description: string;
  priceFrom: number | null;
  priceTo: number | null;
  currency: ProviderServiceCurrency;
  isActive?: boolean;
}): Promise<{ success: boolean; service?: ProviderServiceItem; error?: string }> {
  const perm = assertProviderPermission(params.role);
  if (!perm.allowed) return { success: false, error: perm.error };

  const cleanTitle = params.title.trim();
  const cleanDesc = params.description.trim();
  if (cleanTitle.length < 3) {
    return { success: false, error: 'Le titre doit contenir au moins 3 caractères.' };
  }
  const priceError = validateServicePriceRange(params.priceFrom, params.priceTo);
  if (priceError) {
    return { success: false, error: priceError };
  }
  if (!params.categoryId) {
    return { success: false, error: 'Veuillez sélectionner une catégorie métier valide.' };
  }

  const client = params.client as {
    from: (table: string) => {
      insert: (payload: Record<string, unknown>) => {
        select: (cols: string) => {
          single: () => Promise<{
            data: unknown;
            error: { message: string } | null;
          }>;
        };
      };
    };
  };

  const currency = normalizeProviderServiceCurrency(params.currency);
  const { data, error } = await client
    .from('provider_services')
    .insert({
      provider_id: params.providerId,
      category_id: params.categoryId,
      title: cleanTitle,
      description: cleanDesc || null,
      price_from: params.priceFrom,
      price_to: params.priceTo,
      currency,
      is_active: params.isActive !== false,
    })
    .select(PROVIDER_SERVICES_PUBLIC_SELECT_COLUMNS)
    .single();

  if (error || !data) {
    return {
      success: false,
      error: error?.message ?? "Impossible d'ajouter la prestation.",
    };
  }

  return {
    success: true,
    service: mapProviderServiceRow(
      data as Record<string, unknown>,
      params.providerId,
      () => params.categoryName,
    ),
  };
}

export async function createProviderServiceItem(params: {
  role: AuthoritativeSpaceRole | null;
  providerId: string;
  categoryId: string;
  categoryName: string;
  title: string;
  description: string;
  priceFrom: number | null;
  priceTo: number | null;
  currency: ProviderServiceCurrency;
  isActive?: boolean;
}): Promise<{ success: boolean; service?: ProviderServiceItem; error?: string }> {
  const perm = assertProviderPermission(params.role);
  if (!perm.allowed) return { success: false, error: perm.error };

  const cleanTitle = params.title.trim();
  const cleanDesc = params.description.trim();
  if (cleanTitle.length < 3) {
    return { success: false, error: 'Le titre doit contenir au moins 3 caractères.' };
  }
  const priceError = validateServicePriceRange(params.priceFrom, params.priceTo);
  if (priceError) {
    return { success: false, error: priceError };
  }

  const client = isSupabaseConfigured() ? getSupabaseClient() : null;
  if (!client || !params.providerId) {
    const currency = normalizeProviderServiceCurrency(params.currency);
    return {
      success: true,
      service: {
        id: `local-svc-${Date.now()}`,
        providerId: params.providerId || 'local',
        categoryId: params.categoryId,
        categoryName: params.categoryName || 'Prestation',
        title: cleanTitle,
        description: cleanDesc,
        priceFrom: params.priceFrom,
        priceTo: params.priceTo,
        currency,
        priceLabel: formatProviderServicePrice(params.priceFrom, params.priceTo, currency),
        isActive: params.isActive !== false,
        createdAt: new Date().toISOString(),
        source: 'local',
      },
    };
  }

  return createProviderServiceItemWithClient({
    client: client as unknown as ProviderWorkspaceQueryClient,
    ...params,
  });
}

export async function updateProviderServiceItemWithClient(params: {
  client: ProviderWorkspaceQueryClient;
  role: AuthoritativeSpaceRole | null;
  providerId: string;
  serviceId: string;
  categoryId: string;
  categoryName: string;
  title: string;
  description: string;
  priceFrom: number | null;
  priceTo: number | null;
  currency: ProviderServiceCurrency;
  isActive: boolean;
}): Promise<{ success: boolean; service?: ProviderServiceItem; error?: string }> {
  const perm = assertProviderPermission(params.role);
  if (!perm.allowed) return { success: false, error: perm.error };

  const cleanTitle = params.title.trim();
  if (cleanTitle.length < 3) {
    return { success: false, error: 'Le titre doit contenir au moins 3 caractères.' };
  }
  const priceError = validateServicePriceRange(params.priceFrom, params.priceTo);
  if (priceError) {
    return { success: false, error: priceError };
  }

  const client = params.client as {
    from: (table: string) => {
      update: (payload: Record<string, unknown>) => {
        eq: (col: string, val: string) => {
          eq: (col: string, val: string) => {
            select: (cols: string) => {
              single: () => Promise<{
                data: unknown;
                error: { message: string } | null;
              }>;
            };
          };
        };
      };
    };
  };

  const currency = normalizeProviderServiceCurrency(params.currency);
  const { data, error } = await client
    .from('provider_services')
    .update({
      ...(params.categoryId ? { category_id: params.categoryId } : {}),
      title: cleanTitle,
      description: params.description.trim() || null,
      price_from: params.priceFrom,
      price_to: params.priceTo,
      currency,
      is_active: Boolean(params.isActive),
    })
    .eq('id', params.serviceId)
    .eq('provider_id', params.providerId)
    .select(PROVIDER_SERVICES_PUBLIC_SELECT_COLUMNS)
    .single();

  if (error || !data) {
    return {
      success: false,
      error: error?.message ?? 'Impossible de modifier la prestation.',
    };
  }

  return {
    success: true,
    service: mapProviderServiceRow(
      data as Record<string, unknown>,
      params.providerId,
      () => params.categoryName,
    ),
  };
}

export async function updateProviderServiceItem(params: {
  role: AuthoritativeSpaceRole | null;
  providerId: string;
  serviceId: string;
  categoryId: string;
  categoryName: string;
  title: string;
  description: string;
  priceFrom: number | null;
  priceTo: number | null;
  currency: ProviderServiceCurrency;
  isActive: boolean;
}): Promise<{ success: boolean; service?: ProviderServiceItem; error?: string }> {
  const perm = assertProviderPermission(params.role);
  if (!perm.allowed) return { success: false, error: perm.error };

  const cleanTitle = params.title.trim();
  if (cleanTitle.length < 3) {
    return { success: false, error: 'Le titre doit contenir au moins 3 caractères.' };
  }
  const priceError = validateServicePriceRange(params.priceFrom, params.priceTo);
  if (priceError) {
    return { success: false, error: priceError };
  }

  const client = isSupabaseConfigured() ? getSupabaseClient() : null;
  if (!client || !params.providerId || params.serviceId.startsWith('local-') || params.serviceId.startsWith('svc-')) {
    const currency = normalizeProviderServiceCurrency(params.currency);
    return {
      success: true,
      service: {
        id: params.serviceId,
        providerId: params.providerId || 'local',
        categoryId: params.categoryId,
        categoryName: params.categoryName,
        title: cleanTitle,
        description: params.description.trim(),
        priceFrom: params.priceFrom,
        priceTo: params.priceTo,
        currency,
        priceLabel: formatProviderServicePrice(params.priceFrom, params.priceTo, currency),
        isActive: Boolean(params.isActive),
        createdAt: new Date().toISOString(),
        source: 'local',
      },
    };
  }

  return updateProviderServiceItemWithClient({
    client: client as unknown as ProviderWorkspaceQueryClient,
    ...params,
  });
}

/**
 * Active ou désactive une prestation dans le catalogue (`provider_services.is_active`).
 * Indépendant de la disponibilité générale du prestataire et du mode absence.
 */
export async function setProviderServiceActiveWithClient(params: {
  client: ProviderWorkspaceQueryClient;
  role: AuthoritativeSpaceRole | null;
  providerId: string;
  serviceId: string;
  categoryName: string;
  isActive: boolean;
}): Promise<{ success: boolean; service?: ProviderServiceItem; error?: string }> {
  const perm = assertProviderPermission(params.role);
  if (!perm.allowed) return { success: false, error: perm.error };

  const client = params.client as {
    from: (table: string) => {
      update: (payload: Record<string, unknown>) => {
        eq: (col: string, val: string) => {
          eq: (col: string, val: string) => {
            select: (cols: string) => {
              single: () => Promise<{
                data: unknown;
                error: { message: string } | null;
              }>;
            };
          };
        };
      };
    };
  };

  const { data, error } = await client
    .from('provider_services')
    .update({
      is_active: Boolean(params.isActive),
    })
    .eq('id', params.serviceId)
    .eq('provider_id', params.providerId)
    .select(PROVIDER_SERVICES_PUBLIC_SELECT_COLUMNS)
    .single();

  if (error || !data) {
    return {
      success: false,
      error: error?.message ?? "Impossible de mettre à jour l'état de la prestation.",
    };
  }

  return {
    success: true,
    service: mapProviderServiceRow(
      data as Record<string, unknown>,
      params.providerId,
      () => params.categoryName,
    ),
  };
}

export async function toggleProviderServiceActive(params: {
  role: AuthoritativeSpaceRole | null;
  providerId: string;
  service: ProviderServiceItem;
  nextIsActive: boolean;
}): Promise<{ success: boolean; service?: ProviderServiceItem; error?: string }> {
  const perm = assertProviderPermission(params.role);
  if (!perm.allowed) return { success: false, error: perm.error };

  const client = isSupabaseConfigured() ? getSupabaseClient() : null;
  if (
    !client ||
    !params.providerId ||
    params.service.id.startsWith('local-') ||
    params.service.id.startsWith('svc-')
  ) {
    return {
      success: true,
      service: {
        ...params.service,
        isActive: Boolean(params.nextIsActive),
      },
    };
  }

  return setProviderServiceActiveWithClient({
    client: client as unknown as ProviderWorkspaceQueryClient,
    role: params.role,
    providerId: params.providerId,
    serviceId: params.service.id,
    categoryName: params.service.categoryName,
    isActive: params.nextIsActive,
  });
}

export async function deleteProviderServiceItem(params: {
  role: AuthoritativeSpaceRole | null;
  providerId: string;
  serviceId: string;
}): Promise<{ success: boolean; error?: string }> {
  const perm = assertProviderPermission(params.role);
  if (!perm.allowed) return { success: false, error: perm.error };

  const client = isSupabaseConfigured() ? getSupabaseClient() : null;
  if (!client || !params.providerId || params.serviceId.startsWith('local-') || params.serviceId.startsWith('svc-')) {
    return { success: true };
  }

  const { error } = await client
    .from('provider_services')
    .delete()
    .eq('id', params.serviceId)
    .eq('provider_id', params.providerId);

  if (error) {
    return { success: false, error: error.message };
  }
  return { success: true };
}

export async function updateProviderPricingAndDetails(params: {
  role: AuthoritativeSpaceRole | null;
  providerId: string;
  displayName: string;
  bio: string;
  yearsExperience: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  currency: 'CDF' | 'USD';
}): Promise<{ success: boolean; error?: string }> {
  const perm = assertProviderPermission(params.role);
  if (!perm.allowed) return { success: false, error: perm.error };

  if (
    params.minPrice !== null &&
    params.maxPrice !== null &&
    params.maxPrice < params.minPrice
  ) {
    return {
      success: false,
      error: 'Le tarif maximum doit être supérieur ou égal au tarif minimum.',
    };
  }

  const client = isSupabaseConfigured() ? getSupabaseClient() : null;
  if (!client || !params.providerId) {
    return { success: true };
  }

  // Met à jour uniquement les colonnes modifiables par le prestataire (jamais account_status, is_visible ou verification_badge_status)
  const { error } = await client
    .from('provider_profiles')
    .update({
      display_name: params.displayName.trim(),
      bio: params.bio.trim() || null,
      years_experience: params.yearsExperience,
      min_price: params.minPrice,
      max_price: params.maxPrice,
      currency: params.currency,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', params.providerId);

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true };
}

export async function addProviderServiceArea(params: {
  role: AuthoritativeSpaceRole | null;
  providerId: string;
  commune: string;
}): Promise<{ success: boolean; area?: ProviderAreaItem; error?: string }> {
  const perm = assertProviderPermission(params.role);
  if (!perm.allowed) return { success: false, error: perm.error };

  const cleanCommune = params.commune.trim();
  if (!cleanCommune) {
    return { success: false, error: 'Veuillez sélectionner une commune.' };
  }

  const client = isSupabaseConfigured() ? getSupabaseClient() : null;
  if (!client || !params.providerId) {
    return {
      success: true,
      area: {
        id: `local-area-${Date.now()}`,
        commune: cleanCommune,
        source: 'local',
      },
    };
  }

  const { data, error } = await client
    .from('service_areas')
    .insert({
      provider_id: params.providerId,
      commune: cleanCommune,
    })
    .select('id, commune')
    .single();

  if (error || !data) {
    return {
      success: false,
      error: error?.message ?? "Impossible d'ajouter cette zone.",
    };
  }

  const row = data as Record<string, unknown>;
  return {
    success: true,
    area: {
      id: String(row.id),
      commune: String(row.commune ?? cleanCommune),
      source: 'supabase',
    },
  };
}

export async function removeProviderServiceArea(params: {
  role: AuthoritativeSpaceRole | null;
  providerId: string;
  areaId: string;
}): Promise<{ success: boolean; error?: string }> {
  const perm = assertProviderPermission(params.role);
  if (!perm.allowed) return { success: false, error: perm.error };

  const client = isSupabaseConfigured() ? getSupabaseClient() : null;
  if (!client || !params.providerId || params.areaId.startsWith('local-')) {
    return { success: true };
  }

  const { error } = await client
    .from('service_areas')
    .delete()
    .eq('id', params.areaId)
    .eq('provider_id', params.providerId);

  if (error) {
    return { success: false, error: error.message };
  }
  return { success: true };
}

export async function saveProviderAvailabilitySettings(params: {
  role: AuthoritativeSpaceRole | null;
  settings: S1AbsenceSettingsRecord;
}): Promise<{ success: boolean; settings?: S1AbsenceSettingsRecord; error?: string }> {
  const perm = assertProviderPermission(params.role);
  if (!perm.allowed) return { success: false, error: perm.error };

  if (!isSupabaseConfigured()) {
    const scheduleStart =
      String(params.settings.scheduleStart ?? params.settings.availableFrom ?? '').trim() || null;
    const scheduleEnd =
      String(params.settings.scheduleEnd ?? params.settings.availableUntil ?? '').trim() || null;
    return {
      success: true,
      settings: {
        ...params.settings,
        scheduleStart,
        scheduleEnd,
        availableFrom: scheduleStart,
        availableUntil: scheduleEnd,
        updatedAt: new Date().toISOString(),
      },
    };
  }

  const res = await saveAbsenceSettings(params.settings);
  if (!res.success) {
    return { success: false, error: res.errorMessage };
  }
  return { success: true, settings: res.settings };
}

export function computeProviderEarningsSummary(
  missions: readonly MissionRecord[],
): ProviderEarningsSummary {
  const completedMissions = missions.filter((m) => m.stage === 'completed');
  const inProgressCount = missions.filter(
    (m) =>
      m.stage === 'accepted' ||
      m.stage === 'quote_accepted' ||
      m.stage === 'in_progress' ||
      m.stage === 'work_declared_completed',
  ).length;
  const incomingRequestsCount = missions.filter(
    (m) => m.stage === 'requested' || m.stage === 'awaiting_response',
  ).length;

  let totalCompletedFc = 0;
  let totalCompletedUsd = 0;
  for (const m of completedMissions) {
    if (typeof m.agreedAmount === 'number' && m.agreedAmount > 0) {
      if (m.agreedCurrency === 'USD') {
        totalCompletedUsd += m.agreedAmount;
      } else {
        totalCompletedFc += m.agreedAmount;
      }
    }
  }

  return {
    completedCount: completedMissions.length,
    inProgressCount,
    incomingRequestsCount,
    totalCompletedFc,
    totalCompletedUsd,
    completedMissions: completedMissions
      .slice()
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  };
}
