import { SupabaseClient } from '@supabase/supabase-js';
import {
  AccountType,
  AVATAR_BUCKET_NAME,
  buildSungaAvatarStoragePath,
  isRegistrationLanguageCode,
  RegistrationLanguageCode,
  validateAvatarFileSpec,
} from '../utils/authValidation';
import {
  isSupportedLanguageCode,
  normalizeLanguageCode,
} from '../i18n/languages';
import {
  getActiveSupabaseSession,
  getSupabaseClient,
  getSungaAvatarPublicUrl,
  isSupabaseConfigured,
} from './supabaseClient';

export interface SupabaseCategoryOption {
  id: string;
  name: string;
  slug?: string | null;
  description?: string | null;
  isActive?: boolean;
}

export interface FetchCategoriesResult {
  categories: readonly SupabaseCategoryOption[];
  isAvailable: boolean;
  requiresConfiguration?: boolean;
  errorMessage?: string;
}

export interface AvatarUploadInput {
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
}

export interface AdditionalServiceRegistrationInput {
  categoryId: string;
  title: string;
  description?: string;
  priceFrom?: number | null;
  priceTo?: number | null;
  currency?: 'CDF' | 'USD';
  billingUnit?: string;
}

export interface RegistrationPayload {
  preferredLanguage: RegistrationLanguageCode;
  accountType: AccountType;
  firstName: string;
  lastName: string;
  email: string;
  phoneE164?: string | null;
  commune: string;
  quartier: string;
  avatar?: AvatarUploadInput | null;
  existingAvatarPath?: string | null;
  // Champs exclusifs Prestataire
  displayName?: string;
  category?: SupabaseCategoryOption | null;
  primaryServiceDescription?: string;
  primaryBillingUnit?: string;
  specialties?: readonly string[];
  languages?: readonly string[];
  additionalServices?: readonly AdditionalServiceRegistrationInput[];
  bio?: string;
  yearsExperience?: number | null;
  minPrice?: number | null;
  maxPrice?: number | null;
  serviceAreas?: readonly string[];
  // Indique que l'identité provient uniquement d'un repli metadata sans formulaire/brouillon complet
  isFallbackIdentity?: boolean;
}

export type BackendErrorCategory =
  | 'missing_profile'
  | 'rls_denied'
  | 'network'
  | 'sql_schema'
  | 'duplicate_key'
  | 'auth_expired'
  | 'validation'
  | 'unknown';

export interface RegistrationFailureStage {
  stage: 'auth' | 'avatar' | 'profile' | 'provider_profile';
  code?: string;
  category?: BackendErrorCategory;
  rawMessage?: string;
  message: string;
}

export interface FinalizeRegistrationResult {
  success: boolean;
  authUserId?: string;
  accountType?: AccountType;
  avatarPath?: string | null;
  avatarPublicUrl?: string | null;
  profileCreated?: boolean;
  providerProfileCreated?: boolean;
  providerServiceCreated?: boolean;
  additionalServicesCreatedCount?: number;
  serviceAreasCount?: number;
  deferredCategory?: SupabaseCategoryOption | null;
  warnings: string[];
  failure?: RegistrationFailureStage;
}

export interface SignedInProfileSnapshot {
  found: boolean;
  authUserId: string;
  email: string;
  accountType: AccountType;
  preferredLanguage: string;
  firstName: string;
  lastName: string;
  commune: string;
  quartier: string;
  avatarPath: string | null;
  avatarPublicUrl: string | null;
  errorCategory?: BackendErrorCategory;
  errorCode?: string;
  errorMessage?: string;
  providerProfileMissing?: boolean;
  providerProfileError?: {
    category: BackendErrorCategory;
    code?: string;
    message: string;
  } | null;
  providerProfile?: {
    displayName: string;
    bio: string;
    yearsExperience: number | null;
    minPrice: number | null;
    maxPrice: number | null;
    currency: string;
    commune: string;
    quartier: string;
    isVisible: boolean;
    accountStatus: string;
    verificationBadgeStatus: string;
    verificationValidUntil?: string | null;
  } | null;
}

/**
 * Abstraction minimale des opérations Supabase permettant les tests unitaires
 * sans contourner ni simuler l'architecture réelle.
 */
export interface RegistrationBackendAdapter {
  getSessionUserId: () => Promise<{ userId: string | null; email?: string | null }>;
  uploadAvatar: (
    userId: string,
    path: string,
    blob: Blob,
    contentType: string,
  ) => Promise<{ path: string | null; error?: string }>;
  getAvatarPublicUrl: (path: string) => string | null;
  findProfileById: (userId: string) => Promise<{
    exists: boolean;
    profile?: Record<string, unknown> | null;
    error?: string;
    code?: string;
  }>;
  insertProfile: (
    payload: Record<string, unknown>,
  ) => Promise<{ error?: string; code?: string }>;
  updateProfile: (
    userId: string,
    payload: Record<string, unknown>,
  ) => Promise<{ error?: string; code?: string }>;
  findProviderProfileByUserId: (userId: string) => Promise<{
    exists: boolean;
    providerProfile?: Record<string, unknown> | null;
    error?: string;
    code?: string;
  }>;
  insertProviderProfile: (
    payload: Record<string, unknown>,
  ) => Promise<{ error?: string; code?: string }>;
  updateProviderProfile: (
    userId: string,
    payload: Record<string, unknown>,
  ) => Promise<{ error?: string; code?: string }>;
  findProviderService: (
    providerId: string,
    categoryId: string,
  ) => Promise<{ exists: boolean; error?: string; code?: string }>;
  insertProviderService: (
    payload: Record<string, unknown>,
  ) => Promise<{ error?: string; code?: string }>;
  listProviderServiceTitles?: (
    providerId: string,
  ) => Promise<{ titles: string[]; error?: string; code?: string }>;
  listServiceAreas: (
    providerId: string,
  ) => Promise<{ communes: string[]; error?: string; code?: string }>;
  insertServiceArea: (
    payload: Record<string, unknown>,
  ) => Promise<{ error?: string; code?: string }>;
}

/**
 * Colonnes autorisées sur `public.profiles` conformes au schéma PostgreSQL distant réel.
 * Ni `email` ni `avatar_path` n'existent sur `public.profiles`.
 * - L'e-mail vient exclusivement de la session Supabase Auth (`user.email`).
 * - L'avatar prestataire vient exclusivement de `public.provider_profiles.avatar_path`.
 */
export const CONFIRMED_PROFILES_COLUMNS = [
  'id',
  'first_name',
  'last_name',
  'phone_e164',
  'city',
  'commune',
  'neighborhood',
  'account_type',
  'preferred_language',
  'created_at',
  'updated_at',
] as const;

export const PROFILE_SELF_SELECT_COLUMNS =
  'id, first_name, last_name, phone_e164, city, commune, neighborhood, account_type, preferred_language';

/**
 * Colonnes lues sur `public.provider_profiles` conformes au schéma PostgreSQL distant réel.
 */
export const PROVIDER_PROFILE_SELF_SELECT_COLUMNS =
  'user_id, display_name, bio, years_experience, min_price, max_price, currency, city, commune, neighborhood, avatar_path, is_visible, account_status, verification_badge_status';

function createSupabaseAdapter(client: SupabaseClient): RegistrationBackendAdapter {
  return {
    getSessionUserId: async () => {
      const session = await getActiveSupabaseSession();
      return {
        userId: session?.user?.id ?? null,
        email: session?.user?.email ?? null,
      };
    },
    uploadAvatar: async (_userId, path, blob, contentType) => {
      const { data, error } = await client.storage
        .from(AVATAR_BUCKET_NAME)
        .upload(path, blob, {
          contentType,
          upsert: true,
        });
      if (error) {
        return { path: null, error: error.message };
      }
      return { path: data?.path ?? path };
    },
    getAvatarPublicUrl: (path) => getSungaAvatarPublicUrl(path),
    findProfileById: async (userId) => {
      const { data, error } = await client
        .from('profiles')
        .select(PROFILE_SELF_SELECT_COLUMNS)
        .eq('id', userId)
        .maybeSingle();
      if (error) {
        return { exists: false, error: error.message, code: error.code };
      }
      if (!data?.id) {
        return { exists: false };
      }
      return {
        exists: true,
        profile: data as Record<string, unknown>,
      };
    },
    insertProfile: async (payload) => {
      const { error } = await client.from('profiles').insert(payload);
      return error ? { error: error.message, code: error.code } : {};
    },
    updateProfile: async (userId, payload) => {
      const { error } = await client.from('profiles').update(payload).eq('id', userId);
      return error ? { error: error.message, code: error.code } : {};
    },
    findProviderProfileByUserId: async (userId) => {
      const { data, error } = await client
        .from('provider_profiles')
        .select(PROVIDER_PROFILE_SELF_SELECT_COLUMNS)
        .eq('user_id', userId)
        .maybeSingle();
      if (error) {
        return { exists: false, error: error.message, code: error.code };
      }
      if (!data?.user_id) {
        return { exists: false };
      }
      return {
        exists: true,
        providerProfile: data as Record<string, unknown>,
      };
    },
    insertProviderProfile: async (payload) => {
      const { error } = await client.from('provider_profiles').insert(payload);
      return error ? { error: error.message, code: error.code } : {};
    },
    updateProviderProfile: async (userId, payload) => {
      const { error } = await client
        .from('provider_profiles')
        .update(payload)
        .eq('user_id', userId);
      return error ? { error: error.message, code: error.code } : {};
    },
    findProviderService: async (providerId, categoryId) => {
      const { data, error } = await client
        .from('provider_services')
        .select('id')
        .eq('provider_id', providerId)
        .eq('category_id', categoryId)
        .limit(1)
        .maybeSingle();
      if (error) {
        return { exists: false, error: error.message, code: error.code };
      }
      return { exists: Boolean(data) };
    },
    insertProviderService: async (payload) => {
      const { error } = await client.from('provider_services').insert(payload);
      return error ? { error: error.message, code: error.code } : {};
    },
    listProviderServiceTitles: async (providerId) => {
      const { data, error } = await client
        .from('provider_services')
        .select('title')
        .eq('provider_id', providerId);
      if (error) {
        return { titles: [], error: error.message, code: error.code };
      }
      const titles = Array.isArray(data)
        ? data
            .map((row) => String((row as Record<string, unknown>).title ?? '').trim())
            .filter(Boolean)
        : [];
      return { titles };
    },
    listServiceAreas: async (providerId) => {
      const { data, error } = await client
        .from('service_areas')
        .select('commune')
        .eq('provider_id', providerId);
      if (error) {
        return { communes: [], error: error.message, code: error.code };
      }
      const communes = Array.isArray(data)
        ? data
            .map((row) => String((row as Record<string, unknown>).commune ?? '').trim())
            .filter(Boolean)
        : [];
      return { communes };
    },
    insertServiceArea: async (payload) => {
      const { error } = await client.from('service_areas').insert(payload);
      return error ? { error: error.message, code: error.code } : {};
    },
  };
}

let activeFinalizationCounter = 0;

export function isProfileFinalizationInFlight(): boolean {
  return activeFinalizationCounter > 0;
}

export function classifySupabaseBackendError(
  rawMessage?: string,
  code?: string,
): BackendErrorCategory {
  const lower = (rawMessage ?? '').toLowerCase();
  const normalizedCode = (code ?? '').trim().toUpperCase();

  if (
    normalizedCode === '42501' ||
    lower.includes('row-level security') ||
    lower.includes('violates row-level security policy') ||
    lower.includes('permission denied') ||
    lower.includes('insufficient_privilege')
  ) {
    return 'rls_denied';
  }
  if (
    normalizedCode === '23505' ||
    lower.includes('duplicate key') ||
    lower.includes('unique constraint') ||
    lower.includes('already exists')
  ) {
    return 'duplicate_key';
  }
  if (
    normalizedCode === 'PGRST204' ||
    normalizedCode === '42703' ||
    normalizedCode.startsWith('22') ||
    normalizedCode.startsWith('23') ||
    normalizedCode.startsWith('42') ||
    lower.includes('schema cache') ||
    lower.includes('does not exist') ||
    lower.includes('violates check constraint') ||
    lower.includes('violates not-null constraint') ||
    lower.includes('violates foreign key constraint')
  ) {
    return 'sql_schema';
  }
  if (
    lower.includes('jwt') ||
    lower.includes('expired') ||
    lower.includes('not authenticated') ||
    lower.includes('invalid token')
  ) {
    return 'auth_expired';
  }
  if (
    lower.includes('network') ||
    lower.includes('fetch') ||
    lower.includes('timeout') ||
    lower.includes('failed to fetch') ||
    lower.includes('econn')
  ) {
    return 'network';
  }
  return 'unknown';
}

export function isDuplicateKeyError(message?: string, code?: string): boolean {
  return classifySupabaseBackendError(message, code) === 'duplicate_key';
}

export function isMissingAvatarPathColumnError(
  message?: string,
  code?: string,
): boolean {
  const lower = (message ?? '').toLowerCase();
  const normalizedCode = (code ?? '').trim().toUpperCase();
  if (!lower.includes('avatar_path')) {
    return false;
  }
  return (
    normalizedCode === 'PGRST204' ||
    normalizedCode === '42703' ||
    lower.includes('column') ||
    lower.includes('schema cache')
  );
}

function formatSnapshotReadError(
  rawMessage?: string,
  code?: string,
  tableLabel = 'profiles',
): string {
  const category = classifySupabaseBackendError(rawMessage, code);
  const codeSuffix = code ? ` (${code})` : '';
  switch (category) {
    case 'rls_denied':
      return `Accès refusé par la sécurité Supabase (RLS 42501) lors de la lecture de \`${tableLabel}\`.`;
    case 'sql_schema':
      return `Erreur SQL / schéma Supabase${codeSuffix} lors de la lecture de \`${tableLabel}\` : ${rawMessage || 'requête invalide'}.`;
    case 'network':
      return `Erreur réseau lors de la lecture de \`${tableLabel}\`. Vérifiez votre connexion internet et réessayez.`;
    case 'auth_expired':
      return 'Votre session a expiré ou n’est plus authentifiée. Reconnectez-vous.';
    default:
      return rawMessage
        ? `Erreur de lecture \`${tableLabel}\`${codeSuffix} : ${rawMessage}`
        : `Impossible de lire \`${tableLabel}\`.`;
  }
}

export function mapRegistrationError(
  stage: RegistrationFailureStage['stage'],
  rawMessage?: string,
  code?: string,
): string {
  const lower = (rawMessage ?? '').toLowerCase();
  const category = classifySupabaseBackendError(rawMessage, code);
  const stageLabel =
    stage === 'avatar'
      ? 'envoi de la photo'
      : stage === 'provider_profile'
        ? 'profil prestataire (provider_profiles)'
        : stage === 'auth'
          ? 'authentification'
          : 'profil utilisateur (profiles)';

  if (category === 'network') {
    return 'Problème de connexion réseau. Vos données sont conservées : vérifiez votre connexion puis réessayez.';
  }
  if (category === 'auth_expired') {
    return 'Votre session a expiré. Demandez un nouveau code de vérification par email.';
  }
  if (stage === 'avatar') {
    if (lower.includes('too large') || lower.includes('size') || lower.includes('payload')) {
      return 'Photo trop volumineuse (maximum 5 Mo autorisé). Choisissez une image plus légère.';
    }
    if (lower.includes('mime') || lower.includes('type') || lower.includes('format')) {
      return 'Format de photo non accepté. Utilisez uniquement JPEG, PNG ou WEBP.';
    }
    return "Échec de l'envoi de la photo de profil. Vous pouvez réessayer ou continuer sans photo.";
  }
  if (category === 'rls_denied') {
    return `Accès refusé par la sécurité Supabase (RLS 42501) lors de l’étape ${stageLabel}.`;
  }
  if (category === 'sql_schema') {
    const codeLabel = code ? ` (${code})` : '';
    return `Erreur SQL / schéma Supabase${codeLabel} lors de l’étape ${stageLabel} : ${rawMessage || 'colonne ou contrainte incompatible'}.`;
  }
  if (category === 'duplicate_key') {
    return `Enregistrement déjà existant (23505) lors de l’étape ${stageLabel}.`;
  }
  if (stage === 'profile') {
    return rawMessage
      ? `Échec de création du profil utilisateur : ${rawMessage}`
      : 'Échec de création du profil utilisateur. Votre session reste active : cliquez sur Réessayer.';
  }
  if (stage === 'provider_profile') {
    return rawMessage
      ? `Échec de création du profil prestataire : ${rawMessage}`
      : 'Échec de création du profil prestataire. Votre session reste active : cliquez sur Réessayer.';
  }
  return 'Impossible de finaliser la création de votre compte. Réessayez dans un instant.';
}

/**
 * Charge les catégories actives réelles depuis `public.categories`.
 * Ne retourne jamais de liste fictive en cas d'indisponibilité Supabase.
 */
export async function fetchActiveCategories(): Promise<FetchCategoriesResult> {
  if (!isSupabaseConfigured()) {
    return {
      categories: [],
      isAvailable: false,
      requiresConfiguration: true,
      errorMessage:
        'Catégorie indisponible : configurez VITE_SUPABASE_ANON_KEY pour charger les catégories actives depuis Supabase (public.categories).',
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return {
      categories: [],
      isAvailable: false,
      requiresConfiguration: true,
      errorMessage: 'Client Supabase indisponible.',
    };
  }

  try {
    let { data, error } = await client
      .from('categories')
      .select('id, name, slug, description, is_active')
      .eq('is_active', true)
      .order('name', { ascending: true });

    // Si la colonne is_active diffère sur le schéma distant, relancer la lecture simple sans filtre is_active
    if (error && error.message.toLowerCase().includes('is_active')) {
      const fallback = await client
        .from('categories')
        .select('id, name, slug, description')
        .order('name', { ascending: true });
      data = fallback.data as typeof data;
      error = fallback.error;
    }

    if (error) {
      return {
        categories: [],
        isAvailable: false,
        errorMessage:
          'Catégories indisponibles pour le moment. Vérifiez votre connexion et réessayez.',
      };
    }

    const categories: SupabaseCategoryOption[] = Array.isArray(data)
      ? data
          .map((row: Record<string, unknown>) => ({
            id: String(row.id ?? ''),
            name: String(row.name ?? row.label ?? ''),
            slug: row.slug ? String(row.slug) : null,
            description: row.description ? String(row.description) : null,
            isActive: row.is_active === undefined ? true : Boolean(row.is_active),
          }))
          .filter((item) => item.id.length > 0 && item.name.length > 0)
      : [];

    if (categories.length === 0) {
      return {
        categories: [],
        isAvailable: false,
        errorMessage:
          'Aucune catégorie professionnelle active trouvée dans public.categories.',
      };
    }

    return {
      categories,
      isAvailable: true,
    };
  } catch {
    return {
      categories: [],
      isAvailable: false,
      errorMessage:
        'Problème de connexion lors du chargement des catégories. Réessayez.',
    };
  }
}

function nonEmptyString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function buildSafeProfileUpdatePayload(params: {
  payload: RegistrationPayload;
  existingProfileRow?: Record<string, unknown> | null;
}): Record<string, unknown> {
  const { payload, existingProfileRow } = params;
  const isFallback = Boolean(payload.isFallbackIdentity);
  const existingFirst = nonEmptyString(existingProfileRow?.first_name);
  const existingLast = nonEmptyString(existingProfileRow?.last_name);
  const existingCity = nonEmptyString(existingProfileRow?.city);
  const existingCommune = nonEmptyString(existingProfileRow?.commune);
  const existingNeighborhood = nonEmptyString(existingProfileRow?.neighborhood);
  const existingLang = nonEmptyString(existingProfileRow?.preferred_language);

  const incomingFirst = payload.firstName.trim();
  const incomingLast = payload.lastName.trim();
  const incomingCommune = payload.commune.trim();
  const incomingNeighborhood = payload.quartier.trim();

  // Ne jamais modifier account_type ni envoyer email/avatar_path sur public.profiles.
  const fields: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (incomingFirst && (!isFallback || !existingFirst)) {
    fields.first_name = incomingFirst;
  }
  if (incomingLast && (!isFallback || !existingLast)) {
    fields.last_name = incomingLast;
  }
  const incomingPhone = payload.phoneE164?.trim() ?? '';
  const existingPhone = nonEmptyString(existingProfileRow?.phone_e164);
  if (incomingPhone && (!isFallback || !existingPhone)) {
    fields.phone_e164 = incomingPhone;
  }
  if (!existingCity) {
    fields.city = 'Kinshasa';
  }
  if (incomingCommune && (!isFallback || !existingCommune)) {
    fields.commune = incomingCommune;
  }
  if (incomingNeighborhood) {
    fields.neighborhood = incomingNeighborhood;
  } else if (!existingNeighborhood && existingProfileRow === undefined && !isFallback) {
    fields.neighborhood = null;
  }
  if (!isFallback || !existingLang) {
    fields.preferred_language = payload.preferredLanguage;
  }

  return fields;
}

function buildSafeProviderUpdatePayload(params: {
  payload: RegistrationPayload;
  avatarPath: string | null;
  existingProviderRow?: Record<string, unknown> | null;
  existingProfileRow?: Record<string, unknown> | null;
}): Record<string, unknown> {
  const { payload, avatarPath, existingProviderRow, existingProfileRow } = params;
  const isFallback = Boolean(payload.isFallbackIdentity);
  const existingDisplay = nonEmptyString(existingProviderRow?.display_name);
  const existingBio = nonEmptyString(existingProviderRow?.bio);
  const existingCity = nonEmptyString(existingProviderRow?.city);
  const existingCommune = nonEmptyString(existingProviderRow?.commune);
  const existingNeighborhood = nonEmptyString(existingProviderRow?.neighborhood);

  const fallbackNameFromProfile = [
    nonEmptyString(existingProfileRow?.first_name),
    nonEmptyString(existingProfileRow?.last_name),
  ]
    .filter(Boolean)
    .join(' ');
  const rawDisplayName = (
    payload.displayName?.trim() ||
    `${payload.firstName} ${payload.lastName}`.trim() ||
    fallbackNameFromProfile
  ).trim();

  const updateFields: Record<string, unknown> = {};
  if (rawDisplayName && (!isFallback || !existingDisplay)) {
    updateFields.display_name = rawDisplayName;
  }
  if (payload.bio?.trim()) {
    updateFields.bio = payload.bio.trim();
  } else if (!existingBio && !isFallback && existingProviderRow === undefined) {
    updateFields.bio = null;
  }
  if (typeof payload.yearsExperience === 'number') {
    updateFields.years_experience = payload.yearsExperience;
  }
  if (avatarPath) {
    updateFields.avatar_path = avatarPath;
  }
  if (typeof payload.minPrice === 'number') {
    updateFields.min_price = payload.minPrice;
  }
  if (typeof payload.maxPrice === 'number') {
    updateFields.max_price = payload.maxPrice;
  }
  if (!existingCity) {
    updateFields.city = 'Kinshasa';
  }
  const resolvedCommune =
    payload.commune.trim() || nonEmptyString(existingProfileRow?.commune);
  if (resolvedCommune && (!isFallback || !existingCommune)) {
    updateFields.commune = resolvedCommune;
  }
  const resolvedNeighborhood =
    payload.quartier.trim() || nonEmptyString(existingProfileRow?.neighborhood);
  if (resolvedNeighborhood && (!isFallback || !existingNeighborhood)) {
    updateFields.neighborhood = resolvedNeighborhood;
  }

  return updateFields;
}

/**
 * Pipeline idempotent de finalisation de création de compte SUNGA :
 * 1. Vérifie la session authentifiée (`auth.uid()`).
 * 2. Téléverse la photo de profil dans `sunga-avatars` sous `{auth.uid()}/avatar-{uniqueId}.{ext}`.
 * 3. Crée ou met à jour `public.profiles` (sans jamais modifier `account_type`, en tolérant
 *    la pré-création par trigger `auth.users` / conflit `23505`, et sans écraser les données existantes).
 * 4. Si le compte autoritaire est `provider`, crée ou met à jour `public.provider_profiles`
 *    (sans `main_profession`, avec compte immédiatement `active` / `is_visible = true` et badge `unverified`).
 * 5. Relie le service initial (`public.provider_services`) et les zones (`public.service_areas`).
 */
export async function finalizeSungaRegistration(
  payload: RegistrationPayload,
  adapterOverride?: RegistrationBackendAdapter,
): Promise<FinalizeRegistrationResult> {
  activeFinalizationCounter += 1;
  try {
    const warnings: string[] = [];

    let adapter = adapterOverride;
    if (!adapter) {
      if (!isSupabaseConfigured()) {
        return {
          success: false,
          warnings,
          failure: {
            stage: 'auth',
            category: 'auth_expired',
            message:
              'Configuration Supabase requise (VITE_SUPABASE_ANON_KEY) pour enregistrer votre profil.',
          },
        };
      }
      const client = getSupabaseClient();
      if (!client) {
        return {
          success: false,
          warnings,
          failure: {
            stage: 'auth',
            category: 'unknown',
            message: 'Client Supabase indisponible.',
          },
        };
      }
      adapter = createSupabaseAdapter(client);
    }

    // 1. Récupérer auth.uid() depuis la session authentifiée
    const { userId, email: sessionEmail } = await adapter.getSessionUserId();
    if (!userId) {
      return {
        success: false,
        warnings,
        failure: {
          stage: 'auth',
          category: 'auth_expired',
          message: 'Session expirée ou non authentifiée. Vérifiez à nouveau votre email.',
        },
      };
    }

    // 2. Upload de la photo de profil dans sunga-avatars (si fournie et pas encore envoyée)
    let avatarPath: string | null = payload.existingAvatarPath ?? null;
    if (!avatarPath && payload.avatar) {
      const fileSpecCheck = validateAvatarFileSpec({
        mimeType: payload.avatar.mimeType,
        sizeBytes: payload.avatar.sizeBytes,
      });
      if (!fileSpecCheck.isValid) {
        return {
          success: false,
          authUserId: userId,
          warnings,
          failure: {
            stage: 'avatar',
            category: 'validation',
            message: fileSpecCheck.error || 'Photo invalide.',
          },
        };
      }

      const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const storagePath = buildSungaAvatarStoragePath(
        userId,
        payload.avatar.mimeType,
        uniqueId,
      );
      const uploadRes = await adapter.uploadAvatar(
        userId,
        storagePath,
        payload.avatar.blob,
        payload.avatar.mimeType,
      );

      if (uploadRes.error || !uploadRes.path) {
        return {
          success: false,
          authUserId: userId,
          warnings,
          failure: {
            stage: 'avatar',
            category: classifySupabaseBackendError(uploadRes.error),
            rawMessage: uploadRes.error,
            message: mapRegistrationError('avatar', uploadRes.error),
          },
        };
      }
      avatarPath = uploadRes.path;
    }

    const avatarPublicUrl = avatarPath ? adapter.getAvatarPublicUrl(avatarPath) : null;

    // 3. Création / mise à jour idempotente dans public.profiles
    let existingProfile = await adapter.findProfileById(userId);
    if (existingProfile.error) {
      return {
        success: false,
        authUserId: userId,
        avatarPath,
        avatarPublicUrl,
        warnings,
        failure: {
          stage: 'profile',
          code: existingProfile.code,
          category: classifySupabaseBackendError(
            existingProfile.error,
            existingProfile.code,
          ),
          rawMessage: existingProfile.error,
          message: mapRegistrationError(
            'profile',
            existingProfile.error,
            existingProfile.code,
          ),
        },
      };
    }

    const resolvedEmail = (payload.email || sessionEmail || '').trim().toLowerCase();
    const resolvedFirstName =
      payload.firstName.trim() ||
      nonEmptyString(existingProfile.profile?.first_name) ||
      (resolvedEmail.split('@')[0] ?? '');
    const resolvedLastName =
      payload.lastName.trim() ||
      nonEmptyString(existingProfile.profile?.last_name);
    const resolvedCommune =
      payload.commune.trim() || nonEmptyString(existingProfile.profile?.commune);

    const buildInsertProfilePayload = (): Record<string, unknown> => ({
      id: userId,
      account_type: payload.accountType,
      first_name: resolvedFirstName,
      last_name: resolvedLastName,
      ...(payload.phoneE164?.trim() ? { phone_e164: payload.phoneE164.trim() } : {}),
      city: 'Kinshasa',
      commune: resolvedCommune,
      neighborhood: payload.quartier.trim() || null,
      preferred_language: payload.preferredLanguage,
      updated_at: new Date().toISOString(),
    });

    const runSafeProfileUpdate = async (
      profileRow?: Record<string, unknown> | null,
    ) => {
      const updatePayload = buildSafeProfileUpdatePayload({
        payload,
        existingProfileRow: profileRow,
      });
      return adapter.updateProfile(userId, updatePayload);
    };

    let profileRes: { error?: string; code?: string } = {};
    if (existingProfile.exists) {
      profileRes = await runSafeProfileUpdate(existingProfile.profile);
    } else {
      profileRes = await adapter.insertProfile(buildInsertProfilePayload());

      // Concurrence trigger auth.users -> public.profiles (erreur 23505) : basculer en UPDATE sans écraser les données existantes
      if (
        profileRes.error &&
        isDuplicateKeyError(profileRes.error, profileRes.code)
      ) {
        const refreshed = await adapter.findProfileById(userId);
        if (!refreshed.error && refreshed.exists) {
          existingProfile = refreshed;
        }
        profileRes = await runSafeProfileUpdate(existingProfile.profile);
      }
    }

    if (profileRes.error) {
      return {
        success: false,
        authUserId: userId,
        avatarPath,
        avatarPublicUrl,
        warnings,
        failure: {
          stage: 'profile',
          code: profileRes.code,
          category: classifySupabaseBackendError(profileRes.error, profileRes.code),
          rawMessage: profileRes.error,
          message: mapRegistrationError('profile', profileRes.error, profileRes.code),
        },
      };
    }

    // L'account_type enregistré en DB fait foi s'il existe déjà
    const dbAccountTypeRaw = existingProfile.profile?.account_type;
    const effectiveAccountType: AccountType =
      dbAccountTypeRaw === 'provider'
        ? 'provider'
        : dbAccountTypeRaw === 'client'
          ? 'client'
          : payload.accountType;

    // Si le compte est client, on s'arrête ici (jamais de provider_profiles pour un client)
    if (effectiveAccountType === 'client') {
      if (payload.accountType === 'provider' && existingProfile.exists) {
        return {
          success: false,
          authUserId: userId,
          accountType: 'client',
          avatarPath,
          avatarPublicUrl,
          profileCreated: true,
          providerProfileCreated: false,
          providerServiceCreated: false,
          serviceAreasCount: 0,
          warnings,
          failure: {
            stage: 'provider_profile',
            category: 'validation',
            message:
              'Ce compte est déjà enregistré comme Client. Un compte Client ne peut pas recevoir de profil Prestataire via ce parcours.',
          },
        };
      }
      return {
        success: true,
        authUserId: userId,
        accountType: 'client',
        avatarPath,
        avatarPublicUrl,
        profileCreated: true,
        providerProfileCreated: false,
        providerServiceCreated: false,
        serviceAreasCount: 0,
        warnings,
      };
    }

    // 4. Création / mise à jour idempotente dans public.provider_profiles (même si profiles pré-existait)
    let existingProvider = await adapter.findProviderProfileByUserId(userId);
    if (existingProvider.error) {
      return {
        success: false,
        authUserId: userId,
        avatarPath,
        avatarPublicUrl,
        profileCreated: true,
        warnings,
        failure: {
          stage: 'provider_profile',
          code: existingProvider.code,
          category: classifySupabaseBackendError(
            existingProvider.error,
            existingProvider.code,
          ),
          rawMessage: existingProvider.error,
          message: mapRegistrationError(
            'provider_profile',
            existingProvider.error,
            existingProvider.code,
          ),
        },
      };
    }

    const fallbackDisplayFromProfile = [
      nonEmptyString(existingProfile.profile?.first_name),
      nonEmptyString(existingProfile.profile?.last_name),
    ]
      .filter(Boolean)
      .join(' ');
    const resolvedDisplayName = (
      payload.displayName?.trim() ||
      `${payload.firstName} ${payload.lastName}`.trim() ||
      fallbackDisplayFromProfile ||
      resolvedEmail.split('@')[0] ||
      'Prestataire'
    ).trim();
    const resolvedProviderCommune =
      payload.commune.trim() || nonEmptyString(existingProfile.profile?.commune);
    const resolvedProviderNeighborhood =
      payload.quartier.trim() ||
      nonEmptyString(existingProfile.profile?.neighborhood);

    // IMPORTANT : public.provider_profiles.main_profession n'existe pas sur le schéma distant réel.
    const providerInsertPayload: Record<string, unknown> = {
      user_id: userId,
      display_name: resolvedDisplayName,
      bio: payload.bio?.trim() ? payload.bio.trim() : null,
      years_experience:
        typeof payload.yearsExperience === 'number' ? payload.yearsExperience : null,
      avatar_path: avatarPath,
      min_price: typeof payload.minPrice === 'number' ? payload.minPrice : null,
      max_price: typeof payload.maxPrice === 'number' ? payload.maxPrice : null,
      currency: 'CDF',
      city: 'Kinshasa',
      commune: resolvedProviderCommune,
      neighborhood: resolvedProviderNeighborhood || null,
      is_visible: true,
      account_status: 'active',
      verification_badge_status: 'unverified',
    };

    let providerRes: { error?: string; code?: string } = {};
    if (existingProvider.exists) {
      const safeUpdate = buildSafeProviderUpdatePayload({
        payload,
        avatarPath,
        existingProviderRow: existingProvider.providerProfile,
        existingProfileRow: existingProfile.profile,
      });
      if (Object.keys(safeUpdate).length > 0) {
        providerRes = await adapter.updateProviderProfile(userId, safeUpdate);
      }
    } else {
      providerRes = await adapter.insertProviderProfile(providerInsertPayload);
      // Concurrence 23505 sur provider_profiles : re-lire puis mettre à jour sans écraser les champs existants
      if (
        providerRes.error &&
        isDuplicateKeyError(providerRes.error, providerRes.code)
      ) {
        const refreshedProvider = await adapter.findProviderProfileByUserId(userId);
        if (!refreshedProvider.error && refreshedProvider.exists) {
          existingProvider = refreshedProvider;
        }
        const safeUpdate = buildSafeProviderUpdatePayload({
          payload,
          avatarPath,
          existingProviderRow: existingProvider.providerProfile,
          existingProfileRow: existingProfile.profile,
        });
        providerRes =
          Object.keys(safeUpdate).length > 0
            ? await adapter.updateProviderProfile(userId, safeUpdate)
            : {};
      }
    }

    if (providerRes.error) {
      return {
        success: false,
        authUserId: userId,
        avatarPath,
        avatarPublicUrl,
        profileCreated: true,
        warnings,
        failure: {
          stage: 'provider_profile',
          code: providerRes.code,
          category: classifySupabaseBackendError(
            providerRes.error,
            providerRes.code,
          ),
          rawMessage: providerRes.error,
          message: mapRegistrationError(
            'provider_profile',
            providerRes.error,
            providerRes.code,
          ),
        },
      };
    }

    // 5. Enregistrement idempotent dans public.provider_services
    let providerServiceCreated = false;
    let additionalServicesCreatedCount = 0;
    let deferredCategory: SupabaseCategoryOption | null = null;
    const primaryDescParts: string[] = [];
    if (payload.primaryServiceDescription?.trim()) {
      primaryDescParts.push(payload.primaryServiceDescription.trim());
    } else if (payload.bio?.trim()) {
      primaryDescParts.push(payload.bio.trim());
    }
    if (payload.specialties && payload.specialties.length > 0) {
      const cleanSpecs = payload.specialties.map((s) => s.trim()).filter(Boolean);
      if (cleanSpecs.length > 0) {
        primaryDescParts.push(`Spécialités : ${cleanSpecs.join(', ')}`);
      }
    }
    if (payload.primaryBillingUnit?.trim()) {
      primaryDescParts.push(`Facturation : ${payload.primaryBillingUnit.trim()}`);
    }
    const primaryServiceDesc =
      primaryDescParts.length > 0 ? primaryDescParts.join(' · ') : null;

    if (payload.category?.id) {
      const existingService = await adapter.findProviderService(userId, payload.category.id);
      if (existingService.exists) {
        providerServiceCreated = true;
      } else if (!existingService.error) {
        const insertServiceRes = await adapter.insertProviderService({
          provider_id: userId,
          category_id: payload.category.id,
          title: payload.category.name,
          description: primaryServiceDesc,
          price_from: typeof payload.minPrice === 'number' ? payload.minPrice : null,
          price_to: typeof payload.maxPrice === 'number' ? payload.maxPrice : null,
          currency: 'CDF',
          is_active: true,
        });

        if (
          !insertServiceRes.error ||
          isDuplicateKeyError(insertServiceRes.error, insertServiceRes.code)
        ) {
          providerServiceCreated = true;
        } else {
          deferredCategory = payload.category;
          warnings.push(
            `Votre catégorie « ${payload.category.name} » est conservée et pourra être complétée dans l'assistant de services.`,
          );
        }
      } else {
        deferredCategory = payload.category;
      }
    }

    // Services supplémentaires idempotents (uniquement si renseignés)
    const extraServices = (payload.additionalServices ?? []).filter(
      (svc) => svc.title.trim().length >= 2 && (svc.categoryId.trim() || payload.category?.id),
    );
    if (extraServices.length > 0) {
      const existingTitlesRes = adapter.listProviderServiceTitles
        ? await adapter.listProviderServiceTitles(userId)
        : { titles: [] as string[] };
      const existingTitles = new Set(
        existingTitlesRes.titles.map((t) => t.trim().toLowerCase()),
      );
      if (payload.category?.name) {
        existingTitles.add(payload.category.name.trim().toLowerCase());
      }
      for (const extra of extraServices) {
        const normalizedTitle = extra.title.trim();
        if (existingTitles.has(normalizedTitle.toLowerCase())) {
          additionalServicesCreatedCount += 1;
          continue;
        }
        const descParts: string[] = [];
        if (extra.description?.trim()) descParts.push(extra.description.trim());
        if (extra.billingUnit?.trim()) descParts.push(`Facturation : ${extra.billingUnit.trim()}`);
        const extraRes = await adapter.insertProviderService({
          provider_id: userId,
          category_id: extra.categoryId.trim() || payload.category?.id,
          title: normalizedTitle,
          description: descParts.length > 0 ? descParts.join(' · ') : null,
          price_from: typeof extra.priceFrom === 'number' ? extra.priceFrom : null,
          price_to: typeof extra.priceTo === 'number' ? extra.priceTo : null,
          currency: extra.currency === 'USD' ? 'USD' : 'CDF',
          is_active: true,
        });
        if (
          !extraRes.error ||
          isDuplicateKeyError(extraRes.error, extraRes.code)
        ) {
          existingTitles.add(normalizedTitle.toLowerCase());
          additionalServicesCreatedCount += 1;
        } else {
          warnings.push(
            `Le service « ${normalizedTitle} » pourra être ajouté depuis votre espace prestataire.`,
          );
        }
      }
    }

    // 6. Enregistrement idempotent des zones d'intervention dans public.service_areas
    let serviceAreasCount = 0;
    const uniqueZones = Array.from(
      new Set(
        (payload.serviceAreas ?? [])
          .map((c) => c.trim())
          .filter((c) => c.length > 0),
      ),
    );
    if (uniqueZones.length > 0) {
      const existingAreas = await adapter.listServiceAreas(userId);
      if (!existingAreas.error) {
        const existingSet = new Set(existingAreas.communes.map((c) => c.toLowerCase()));
        for (const zoneCommune of uniqueZones) {
          if (existingSet.has(zoneCommune.toLowerCase())) {
            serviceAreasCount += 1;
            continue;
          }
          const areaRes = await adapter.insertServiceArea({
            provider_id: userId,
            city: 'Kinshasa',
            commune: zoneCommune,
          });
          if (
            !areaRes.error ||
            isDuplicateKeyError(areaRes.error, areaRes.code)
          ) {
            serviceAreasCount += 1;
          }
        }
      }
    }

    return {
      success: true,
      authUserId: userId,
      accountType: 'provider',
      avatarPath,
      avatarPublicUrl,
      profileCreated: true,
      providerProfileCreated: true,
      providerServiceCreated,
      additionalServicesCreatedCount,
      serviceAreasCount,
      deferredCategory,
      warnings,
    };
  } finally {
    activeFinalizationCounter = Math.max(0, activeFinalizationCounter - 1);
  }
}

export interface ProfileSnapshotReader {
  readProfile: (userId: string) => Promise<{
    data: Record<string, unknown> | null;
    error: { message: string; code?: string } | null;
  }>;
  readProviderProfile: (userId: string) => Promise<{
    data: Record<string, unknown> | null;
    error: { message: string; code?: string } | null;
  }>;
}

/**
 * Charge le profil réel de l'utilisateur connecté depuis public.profiles et public.provider_profiles.
 * Distingue explicitement :
 * - fiche absente (`found: false, errorCategory: 'missing_profile'`)
 * - erreur RLS (`errorCategory: 'rls_denied'`)
 * - erreur SQL/schéma (`errorCategory: 'sql_schema'`)
 * - erreur réseau (`errorCategory: 'network'`)
 */
export async function fetchSignedInProfileSnapshot(
  userId: string,
  fallbackEmail = '',
  readerOverride?: ProfileSnapshotReader,
): Promise<SignedInProfileSnapshot | null> {
  let reader = readerOverride;
  if (!reader) {
    if (!isSupabaseConfigured()) return null;
    const client = getSupabaseClient();
    if (!client) return null;
    reader = {
      readProfile: async (uid) => {
        const primary = await client
          .from('profiles')
          .select(`${PROFILE_SELF_SELECT_COLUMNS}, avatar_path`)
          .eq('id', uid)
          .maybeSingle();
        if (
          primary.error &&
          (primary.error.code === '42703' ||
            primary.error.code === 'PGRST204' ||
            primary.error.message?.toLowerCase().includes('avatar_path'))
        ) {
          const fallback = await client
            .from('profiles')
            .select(PROFILE_SELF_SELECT_COLUMNS)
            .eq('id', uid)
            .maybeSingle();
          return {
            data: (fallback.data as Record<string, unknown> | null) ?? null,
            error: fallback.error
              ? { message: fallback.error.message, code: fallback.error.code }
              : null,
          };
        }
        return {
          data: (primary.data as Record<string, unknown> | null) ?? null,
          error: primary.error
            ? { message: primary.error.message, code: primary.error.code }
            : null,
        };
      },
      readProviderProfile: async (uid) => {
        const primary = await client
          .from('provider_profiles')
          .select(`${PROVIDER_PROFILE_SELF_SELECT_COLUMNS}, verification_valid_until`)
          .eq('user_id', uid)
          .maybeSingle();
        if (
          primary.error &&
          (primary.error.code === '42703' ||
            primary.error.code === 'PGRST204' ||
            primary.error.message?.toLowerCase().includes('verification_valid_until'))
        ) {
          const fallback = await client
            .from('provider_profiles')
            .select(PROVIDER_PROFILE_SELF_SELECT_COLUMNS)
            .eq('user_id', uid)
            .maybeSingle();
          return {
            data: (fallback.data as Record<string, unknown> | null) ?? null,
            error: fallback.error
              ? { message: fallback.error.message, code: fallback.error.code }
              : null,
          };
        }
        return {
          data: (primary.data as Record<string, unknown> | null) ?? null,
          error: primary.error
            ? { message: primary.error.message, code: primary.error.code }
            : null,
        };
      },
    };
  }

  try {
    const { data: profileRow, error: profileErr } = await reader.readProfile(userId);

    if (profileErr) {
      return {
        found: false,
        authUserId: userId,
        email: fallbackEmail,
        accountType: 'client',
        preferredLanguage: 'fr',
        firstName: '',
        lastName: '',
        commune: '',
        quartier: '',
        avatarPath: null,
        avatarPublicUrl: null,
        errorCategory: classifySupabaseBackendError(
          profileErr.message,
          profileErr.code,
        ),
        errorCode: profileErr.code,
        errorMessage: formatSnapshotReadError(
          profileErr.message,
          profileErr.code,
          'public.profiles',
        ),
      };
    }

    if (!profileRow) {
      return {
        found: false,
        authUserId: userId,
        email: fallbackEmail,
        accountType: 'client',
        preferredLanguage: 'fr',
        firstName: '',
        lastName: '',
        commune: '',
        quartier: '',
        avatarPath: null,
        avatarPublicUrl: null,
        errorCategory: 'missing_profile',
        errorMessage: 'Votre fiche `public.profiles` est absente en base de données.',
      };
    }

    const row = profileRow;
    if (row.account_type !== 'client' && row.account_type !== 'provider') {
      return {
        found: false,
        authUserId: userId,
        email: fallbackEmail,
        accountType: 'client',
        preferredLanguage: 'fr',
        firstName: '',
        lastName: '',
        commune: '',
        quartier: '',
        avatarPath: null,
        avatarPublicUrl: null,
        errorCategory: 'sql_schema',
        errorMessage:
          'Type de compte invalide dans `public.profiles.account_type`.',
      };
    }
    const accountType: AccountType = row.account_type;
    const rawLang = String(row.preferred_language ?? 'fr');
    const preferredLanguage = isSupportedLanguageCode(rawLang)
      ? rawLang
      : normalizeLanguageCode(rawLang);

    let providerRow: Record<string, unknown> | null = null;
    let providerProfileMissing = false;
    let providerProfileError: SignedInProfileSnapshot['providerProfileError'] = null;

    if (accountType === 'provider') {
      const { data: pData, error: pErr } = await reader.readProviderProfile(userId);
      if (pErr) {
        providerProfileError = {
          category: classifySupabaseBackendError(pErr.message, pErr.code),
          code: pErr.code,
          message: formatSnapshotReadError(
            pErr.message,
            pErr.code,
            'public.provider_profiles',
          ),
        };
      } else if (pData) {
        providerRow = pData;
      } else {
        providerProfileMissing = true;
      }
    }

    const rawAvatarPath =
      (providerRow?.avatar_path ? String(providerRow.avatar_path).trim() : '') ||
      (row.avatar_path ? String(row.avatar_path).trim() : '') ||
      null;

    return {
      found: true,
      authUserId: userId,
      email: fallbackEmail,
      accountType,
      preferredLanguage,
      firstName: String(row.first_name ?? ''),
      lastName: String(row.last_name ?? ''),
      commune: String(row.commune ?? ''),
      quartier: String(row.neighborhood ?? ''),
      avatarPath: rawAvatarPath,
      avatarPublicUrl: getSungaAvatarPublicUrl(rawAvatarPath),
      providerProfileMissing,
      providerProfileError,
      providerProfile: providerRow
        ? {
            displayName: String(providerRow.display_name ?? ''),
            bio: String(providerRow.bio ?? ''),
            yearsExperience:
              typeof providerRow.years_experience === 'number'
                ? providerRow.years_experience
                : null,
            minPrice:
              typeof providerRow.min_price === 'number' ? providerRow.min_price : null,
            maxPrice:
              typeof providerRow.max_price === 'number' ? providerRow.max_price : null,
            currency: String(providerRow.currency ?? 'CDF'),
            commune: String(providerRow.commune ?? ''),
            quartier: String(providerRow.neighborhood ?? ''),
            isVisible: providerRow.is_visible !== false,
            accountStatus: String(providerRow.account_status ?? 'active'),
            verificationBadgeStatus: String(
              providerRow.verification_badge_status ?? 'unverified',
            ),
            verificationValidUntil:
              typeof providerRow.verification_valid_until === 'string'
                ? providerRow.verification_valid_until
                : null,
          }
        : null,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Erreur réseau inattendue.';
    return {
      found: false,
      authUserId: userId,
      email: fallbackEmail,
      accountType: 'client',
      preferredLanguage: 'fr',
      firstName: '',
      lastName: '',
      commune: '',
      quartier: '',
      avatarPath: null,
      avatarPublicUrl: null,
      errorCategory: 'network',
      errorMessage: formatSnapshotReadError(rawMsg, undefined, 'public.profiles'),
    };
  }
}

// ---------------------------------------------------------------------------
// Persistance temporaire du profil en attente de confirmation par lien e-mail
// IMPORTANT : ne jamais stocker le mot de passe ici.
// ---------------------------------------------------------------------------

const PENDING_REG_DRAFT_STORAGE_KEY = 'sunga_pending_registration_draft_v1';

export interface PendingRegistrationDraft {
  email: string;
  preferredLanguage: RegistrationLanguageCode;
  accountType: AccountType;
  firstName: string;
  lastName: string;
  commune: string;
  quartier: string;
  phoneE164?: string | null;
  displayName?: string;
  category?: SupabaseCategoryOption | null;
  primaryServiceDescription?: string;
  primaryBillingUnit?: string;
  specialties?: readonly string[];
  languages?: readonly string[];
  additionalServices?: readonly AdditionalServiceRegistrationInput[];
  bio?: string;
  yearsExperience?: number | null;
  minPrice?: number | null;
  maxPrice?: number | null;
  serviceAreas?: readonly string[];
  avatarDataUrl?: string | null;
  avatarMimeType?: string | null;
  avatarSizeBytes?: number | null;
  savedAtIso: string;
}

export async function blobToDataUrl(blob: Blob): Promise<string | null> {
  if (typeof FileReader === 'undefined') return null;
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      resolve(typeof reader.result === 'string' ? reader.result : null);
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

export function dataUrlToBlob(
  dataUrl: string,
  fallbackMime = 'image/jpeg',
): Blob | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length !== 2) return null;
    const header = parts[0] ?? '';
    const base64 = parts[1] ?? '';
    const mimeMatch = header.match(/data:([^;]+);base64/i);
    const mimeType = mimeMatch?.[1] ?? fallbackMime;
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  } catch {
    return null;
  }
}

export function savePendingRegistrationDraft(
  draft: PendingRegistrationDraft,
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const safeCopy: PendingRegistrationDraft = {
    email: draft.email.trim().toLowerCase(),
    preferredLanguage: draft.preferredLanguage,
    accountType: draft.accountType,
    firstName: draft.firstName.trim(),
    lastName: draft.lastName.trim(),
    commune: draft.commune.trim(),
    quartier: draft.quartier.trim(),
    phoneE164: draft.phoneE164?.trim() || null,
    displayName: draft.displayName?.trim(),
    category: draft.category ?? null,
    primaryServiceDescription: draft.primaryServiceDescription?.trim(),
    primaryBillingUnit: draft.primaryBillingUnit?.trim(),
    specialties: draft.specialties ?? [],
    languages: draft.languages ?? [],
    additionalServices: draft.additionalServices ?? [],
    bio: draft.bio?.trim(),
    yearsExperience: draft.yearsExperience ?? null,
    minPrice: draft.minPrice ?? null,
    maxPrice: draft.maxPrice ?? null,
    serviceAreas: draft.serviceAreas ?? [],
    avatarDataUrl: draft.avatarDataUrl ?? null,
    avatarMimeType: draft.avatarMimeType ?? null,
    avatarSizeBytes: draft.avatarSizeBytes ?? null,
    savedAtIso: draft.savedAtIso,
  };
  try {
    window.localStorage.setItem(
      PENDING_REG_DRAFT_STORAGE_KEY,
      JSON.stringify(safeCopy),
    );
  } catch {
    // Si la photo dépasse le quota localStorage, conserver les champs texte sans photo
    try {
      window.localStorage.setItem(
        PENDING_REG_DRAFT_STORAGE_KEY,
        JSON.stringify({
          ...safeCopy,
          avatarDataUrl: null,
          avatarMimeType: null,
          avatarSizeBytes: null,
        }),
      );
    } catch {
      // ignorer
    }
  }
}

export function loadPendingRegistrationDraft(
  expectedEmail?: string | null,
): PendingRegistrationDraft | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(PENDING_REG_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingRegistrationDraft;
    if (!parsed || typeof parsed.email !== 'string') return null;
    if (
      expectedEmail &&
      parsed.email.trim().toLowerCase() !== expectedEmail.trim().toLowerCase()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingRegistrationDraft(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(PENDING_REG_DRAFT_STORAGE_KEY);
  } catch {
    // ignorer
  }
}

export function buildRegistrationPayloadFromDraftOrUser(params: {
  userId: string;
  email: string;
  userMetadata?: Record<string, unknown>;
  draft?: PendingRegistrationDraft | null;
}): RegistrationPayload {
  const draft = params.draft;
  if (draft) {
    let avatar: AvatarUploadInput | null = null;
    if (draft.avatarDataUrl && draft.avatarMimeType) {
      const blob = dataUrlToBlob(draft.avatarDataUrl, draft.avatarMimeType);
      if (blob) {
        avatar = {
          blob,
          mimeType: draft.avatarMimeType,
          sizeBytes: draft.avatarSizeBytes ?? blob.size,
        };
      }
    }

    return {
      preferredLanguage: isRegistrationLanguageCode(draft.preferredLanguage)
        ? draft.preferredLanguage
        : 'fr',
      accountType: draft.accountType === 'provider' ? 'provider' : 'client',
      firstName: draft.firstName,
      lastName: draft.lastName,
      email: params.email,
      phoneE164: draft.phoneE164 ?? null,
      commune: draft.commune,
      quartier: draft.quartier,
      avatar,
      displayName: draft.displayName,
      category: draft.category ?? null,
      primaryServiceDescription: draft.primaryServiceDescription,
      primaryBillingUnit: draft.primaryBillingUnit,
      specialties: draft.specialties ?? [],
      languages: draft.languages ?? [],
      additionalServices: draft.additionalServices ?? [],
      bio: draft.bio,
      yearsExperience: draft.yearsExperience ?? null,
      minPrice: draft.minPrice ?? null,
      maxPrice: draft.maxPrice ?? null,
      serviceAreas: draft.serviceAreas ?? [],
      isFallbackIdentity: false,
    };
  }

  const meta = params.userMetadata ?? {};
  const rawLang =
    typeof meta.preferred_language === 'string' ? meta.preferred_language : 'fr';
  const accountType: AccountType =
    meta.account_type === 'provider' ? 'provider' : 'client';
  const firstName =
    typeof meta.first_name === 'string' ? meta.first_name.trim() : '';
  const lastName =
    typeof meta.last_name === 'string' ? meta.last_name.trim() : '';
  const quartier =
    typeof meta.neighborhood === 'string' && meta.neighborhood.trim()
      ? meta.neighborhood.trim()
      : typeof meta.quartier === 'string'
        ? meta.quartier.trim()
        : '';

  return {
    preferredLanguage: isRegistrationLanguageCode(rawLang) ? rawLang : 'fr',
    accountType,
    firstName,
    lastName,
    email: params.email,
    commune: typeof meta.commune === 'string' ? meta.commune.trim() : '',
    quartier,
    displayName:
      accountType === 'provider' &&
      typeof meta.display_name === 'string' &&
      meta.display_name.trim()
        ? meta.display_name.trim()
        : undefined,
    isFallbackIdentity: true,
  };
}

export interface ResolveAuthenticatedAccountResult {
  status: 'ready' | 'finalization_failed' | 'error';
  snapshot: SignedInProfileSnapshot | null;
  wasNewlyFinalized: boolean;
  warnings: string[];
  failure?: RegistrationFailureStage;
  errorCategory?: BackendErrorCategory;
  errorCode?: string;
  errorMessage?: string;
  payloadUsed?: RegistrationPayload;
}

/**
 * Coordinateur unique de résolution et récupération post-auth (Callback e-mail, Login, syncUser, Native) :
 * - Ne lit JAMAIS `user_metadata` comme autorité finale pour attribuer le rôle (seul le snapshot DB fait foi).
 * - Si `public.profiles` manque (`missing_profile`), tente `finalizeSungaRegistration()` puis relit le snapshot DB.
 * - Si `public.profiles` existe (ex: trigger PostgreSQL `auth.users`) mais `provider_profiles` manque
 *   pour un Prestataire OU un brouillon correspondant est en attente, poursuit la finalisation Prestataire/Avatar.
 * - Ne masque jamais `finRes.failure` et distingue RLS (`42501`), SQL (`PGRST204`), réseau et fiche absente.
 */
export async function resolveAuthenticatedAccountRegistration(params: {
  userId: string;
  email: string;
  userMetadata?: Record<string, unknown>;
  draft?: PendingRegistrationDraft | null;
  skipAvatar?: boolean;
  snapshotReaderOverride?: ProfileSnapshotReader;
  adapterOverride?: RegistrationBackendAdapter;
  clearDraftOnSuccess?: () => void;
}): Promise<ResolveAuthenticatedAccountResult> {
  activeFinalizationCounter += 1;
  try {
    const normalizedEmail = params.email.trim().toLowerCase();
    const initialSnapshot = await fetchSignedInProfileSnapshot(
      params.userId,
      normalizedEmail,
      params.snapshotReaderOverride,
    );

    if (!initialSnapshot) {
      return {
        status: 'error',
        snapshot: null,
        wasNewlyFinalized: false,
        warnings: [],
        errorCategory: 'unknown',
        errorMessage: 'Client Supabase indisponible ou non configuré.',
      };
    }

    // Erreur réelle lors de la lecture de `public.profiles` (RLS, SQL, réseau) : remonter immédiatement
    if (
      !initialSnapshot.found &&
      initialSnapshot.errorCategory !== 'missing_profile'
    ) {
      return {
        status: 'error',
        snapshot: initialSnapshot,
        wasNewlyFinalized: false,
        warnings: [],
        errorCategory: initialSnapshot.errorCategory,
        errorCode: initialSnapshot.errorCode,
        errorMessage: initialSnapshot.errorMessage,
      };
    }

    // Erreur lors de la lecture de `public.provider_profiles` (RLS, SQL, réseau) pour un Prestataire existant
    if (initialSnapshot.found && initialSnapshot.providerProfileError) {
      return {
        status: 'error',
        snapshot: initialSnapshot,
        wasNewlyFinalized: false,
        warnings: [],
        errorCategory: initialSnapshot.providerProfileError.category,
        errorCode: initialSnapshot.providerProfileError.code,
        errorMessage: initialSnapshot.providerProfileError.message,
      };
    }

    const hasPendingDraft = Boolean(params.draft);
    const needsProfileCreation = !initialSnapshot.found;
    const needsProviderCompletion =
      initialSnapshot.found &&
      initialSnapshot.accountType === 'provider' &&
      Boolean(initialSnapshot.providerProfileMissing);

    if (!needsProfileCreation && !needsProviderCompletion && !hasPendingDraft) {
      return {
        status: 'ready',
        snapshot: initialSnapshot,
        wasNewlyFinalized: false,
        warnings: [],
      };
    }

    // Si `public.profiles` manque mais qu'on n'a ni brouillon ni métadonnée account_type explicite,
    // on refuse d'inventer un rôle par défaut en silence.
    const metaAccountType = params.userMetadata?.account_type;
    const hasExplicitRoleForCreation =
      Boolean(params.draft?.accountType) ||
      metaAccountType === 'client' ||
      metaAccountType === 'provider';

    if (needsProfileCreation && !hasExplicitRoleForCreation) {
      return {
        status: 'error',
        snapshot: initialSnapshot,
        wasNewlyFinalized: false,
        warnings: [],
        errorCategory: 'missing_profile',
        errorMessage:
          'Votre compte est authentifié, mais aucune fiche `public.profiles` ni type de compte enregistré n’ont été trouvés. Veuillez finaliser votre inscription.',
      };
    }

    const payload = buildRegistrationPayloadFromDraftOrUser({
      userId: params.userId,
      email: normalizedEmail,
      userMetadata: params.userMetadata,
      draft: params.draft,
    });

    // Si `public.profiles` existe déjà en DB, son `account_type` est autoritaire
    if (initialSnapshot.found) {
      payload.accountType = initialSnapshot.accountType;
      if (!payload.firstName && initialSnapshot.firstName) {
        payload.firstName = initialSnapshot.firstName;
      }
      if (!payload.lastName && initialSnapshot.lastName) {
        payload.lastName = initialSnapshot.lastName;
      }
      if (!payload.commune && initialSnapshot.commune) {
        payload.commune = initialSnapshot.commune;
      }
      if (!payload.quartier && initialSnapshot.quartier) {
        payload.quartier = initialSnapshot.quartier;
      }
    }

    if (params.skipAvatar) {
      payload.avatar = null;
    }

    const finRes = await finalizeSungaRegistration(payload, params.adapterOverride);
    if (!finRes.success) {
      return {
        status: 'finalization_failed',
        snapshot: initialSnapshot.found ? initialSnapshot : null,
        wasNewlyFinalized: false,
        warnings: finRes.warnings,
        failure: finRes.failure,
        errorCategory: finRes.failure?.category,
        errorCode: finRes.failure?.code,
        errorMessage:
          finRes.failure?.message ||
          'La finalisation du profil Supabase a échoué.',
        payloadUsed: payload,
      };
    }

    params.clearDraftOnSuccess?.();

    const refreshedSnapshot = await fetchSignedInProfileSnapshot(
      params.userId,
      normalizedEmail,
      params.snapshotReaderOverride,
    );

    if (!refreshedSnapshot || !refreshedSnapshot.found) {
      return {
        status: 'error',
        snapshot: refreshedSnapshot,
        wasNewlyFinalized: false,
        warnings: finRes.warnings,
        errorCategory: refreshedSnapshot?.errorCategory ?? 'missing_profile',
        errorCode: refreshedSnapshot?.errorCode,
        errorMessage:
          refreshedSnapshot?.errorMessage ||
          'La finalisation a réussi mais le profil reste illisible depuis Supabase.',
        payloadUsed: payload,
      };
    }

    if (
      refreshedSnapshot.accountType === 'provider' &&
      (refreshedSnapshot.providerProfileMissing || refreshedSnapshot.providerProfileError)
    ) {
      return {
        status: 'error',
        snapshot: refreshedSnapshot,
        wasNewlyFinalized: false,
        warnings: finRes.warnings,
        errorCategory:
          refreshedSnapshot.providerProfileError?.category ?? 'sql_schema',
        errorCode: refreshedSnapshot.providerProfileError?.code,
        errorMessage:
          refreshedSnapshot.providerProfileError?.message ||
          'Votre fiche `public.provider_profiles` est toujours introuvable après finalisation.',
        payloadUsed: payload,
      };
    }

    return {
      status: 'ready',
      snapshot: refreshedSnapshot,
      wasNewlyFinalized: true,
      warnings: finRes.warnings,
      payloadUsed: payload,
    };
  } finally {
    activeFinalizationCounter = Math.max(0, activeFinalizationCounter - 1);
  }
}

/**
 * Permet de mettre à jour ou d'ajouter une photo de profil (avatar) à tout moment
 * pour un utilisateur authentifié, en écrasant proprement l'ancienne via upsert: true.
 */
export async function updateUserProfileAvatar(params: {
  userId: string;
  avatar: AvatarUploadInput;
}): Promise<{
  success: boolean;
  avatarPath?: string | null;
  avatarPublicUrl?: string | null;
  errorMessage?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { success: false, errorMessage: 'Supabase non configuré.' };
  }
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, errorMessage: 'Client Supabase introuvable.' };
  }
  const adapter = createSupabaseAdapter(client);
  const storagePath = buildSungaAvatarStoragePath(
    params.userId,
    params.avatar.mimeType,
    Math.random().toString(36).substring(2, 9),
  );
  const uploadRes = await adapter.uploadAvatar(
    params.userId,
    storagePath,
    params.avatar.blob,
    params.avatar.mimeType,
  );
  if (uploadRes.error || !uploadRes.path) {
    return {
      success: false,
      errorMessage: mapRegistrationError('avatar', uploadRes.error),
    };
  }
  const avatarPath = uploadRes.path;
  const avatarPublicUrl = adapter.getAvatarPublicUrl(avatarPath);

  const existingProfile = await adapter.findProfileById(params.userId);
  if (existingProfile.error) {
    return {
      success: false,
      errorMessage: mapRegistrationError(
        'profile',
        existingProfile.error,
        existingProfile.code,
      ),
    };
  }

  if (existingProfile.profile?.account_type === 'provider') {
    const providerUpdate = await adapter.updateProviderProfile(params.userId, {
      avatar_path: avatarPath,
    });
    if (providerUpdate.error) {
      return {
        success: false,
        errorMessage: mapRegistrationError(
          'provider_profile',
          providerUpdate.error,
          providerUpdate.code,
        ),
      };
    }
  }

  // Enregistre également `profiles.avatar_path` lorsque la colonne est présente sur la base
  // (clients et prestataires) tout en restant tolérant si la migration n'est pas encore exécutée.
  const profileAvatarUpdate = await adapter.updateProfile(params.userId, {
    avatar_path: avatarPath,
  });
  if (
    profileAvatarUpdate.error &&
    profileAvatarUpdate.code !== '42703' &&
    profileAvatarUpdate.code !== 'PGRST204' &&
    !profileAvatarUpdate.error.toLowerCase().includes('avatar_path')
  ) {
    // Pour un prestataire dont `provider_profiles.avatar_path` a déjà réussi, on n'échoue pas.
    if (existingProfile.profile?.account_type !== 'provider') {
      return {
        success: false,
        errorMessage: mapRegistrationError(
          'profile',
          profileAvatarUpdate.error,
          profileAvatarUpdate.code,
        ),
      };
    }
  }

  return {
    success: true,
    avatarPath,
    avatarPublicUrl,
  };
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Persiste immédiatement la langue d'interface choisie (parmi les 25 langues SUNGA)
 * dans `public.profiles.preferred_language` pour l'utilisateur authentifié afin d'assurer
 * la synchronisation multi-appareils. Ne modifie aucune autre colonne.
 */
export async function persistPreferredLanguageToSupabase(
  userId: string | null | undefined,
  languageCode: string,
): Promise<{ success: boolean; error?: string }> {
  if (!userId || !UUID_RE.test(userId)) {
    return { success: false, error: 'non_authenticated' };
  }
  if (!isSupportedLanguageCode(languageCode)) {
    return { success: false, error: 'unsupported_language' };
  }
  if (!isSupabaseConfigured()) {
    return { success: false, error: 'supabase_unconfigured' };
  }
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, error: 'supabase_unavailable' };
  }
  try {
    const { error } = await client
      .from('profiles')
      .update({
        preferred_language: languageCode,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);
    if (error) {
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Finalisation strictement dédiée aux comptes CLIENT :
 * - Force `accountType = 'client'`.
 * - Ne crée jamais de ligne `public.provider_profiles`.
 * - Refuse de convertir silencieusement un compte Prestataire existant en Client.
 */
export async function finalizeClientRegistration(
  payload: Omit<
    RegistrationPayload,
    | 'accountType'
    | 'displayName'
    | 'category'
    | 'primaryServiceDescription'
    | 'primaryBillingUnit'
    | 'specialties'
    | 'languages'
    | 'additionalServices'
    | 'bio'
    | 'yearsExperience'
    | 'minPrice'
    | 'maxPrice'
    | 'serviceAreas'
  >,
  adapterOverride?: RegistrationBackendAdapter,
): Promise<FinalizeRegistrationResult> {
  if (adapterOverride) {
    const { userId } = await adapterOverride.getSessionUserId();
    if (userId) {
      const existing = await adapterOverride.findProfileById(userId);
      if (existing.exists && existing.profile?.account_type === 'provider') {
        return {
          success: false,
          authUserId: userId,
          accountType: 'provider',
          warnings: [],
          failure: {
            stage: 'profile',
            category: 'validation',
            message:
              'Ce compte est déjà enregistré comme Prestataire. Utilisez la connexion avec votre profil Prestataire.',
          },
        };
      }
    }
  } else if (isSupabaseConfigured()) {
    const client = getSupabaseClient();
    const session = await getActiveSupabaseSession();
    if (client && session?.user?.id) {
      const { data } = await client
        .from('profiles')
        .select(PROFILE_SELF_SELECT_COLUMNS)
        .eq('id', session.user.id)
        .maybeSingle();
      if ((data as { account_type?: string } | null)?.account_type === 'provider') {
        return {
          success: false,
          authUserId: session.user.id,
          accountType: 'provider',
          warnings: [],
          failure: {
            stage: 'profile',
            category: 'validation',
            message:
              'Ce compte est déjà enregistré comme Prestataire. Utilisez la connexion avec votre profil Prestataire.',
          },
        };
      }
    }
  }

  return finalizeSungaRegistration(
    {
      ...payload,
      accountType: 'client',
      displayName: undefined,
      category: null,
      additionalServices: [],
      serviceAreas: [],
    },
    adapterOverride,
  );
}

/**
 * Finalisation strictement dédiée aux comptes PRESTATAIRE :
 * - Force `accountType = 'provider'`.
 * - Refuse de créer un `provider_profiles` pour un compte déjà enregistré en `client`.
 * - Le compte est immédiatement `active`, `is_visible = true`, badge `unverified`.
 */
export async function finalizeProviderRegistration(
  payload: Omit<RegistrationPayload, 'accountType'>,
  adapterOverride?: RegistrationBackendAdapter,
): Promise<FinalizeRegistrationResult> {
  return finalizeSungaRegistration(
    {
      ...payload,
      accountType: 'provider',
    },
    adapterOverride,
  );
}

/**
 * Vérifie si un compte Prestataire existant n'a pas encore de ligne `public.provider_profiles`
 * et la crée de façon idempotente sans modifier les comptes existants ni exiger de badge bleu.
 */
export async function ensureMissingProviderProfile(params: {
  userId: string;
  email: string;
  fallbackFirstName?: string;
  fallbackLastName?: string;
  fallbackDisplayName?: string;
  fallbackCommune?: string;
  fallbackNeighborhood?: string;
  preferredLanguage?: RegistrationLanguageCode;
  adapterOverride?: RegistrationBackendAdapter;
}): Promise<{
  status: 'already_present' | 'created' | 'not_provider' | 'error';
  message?: string;
}> {
  const snapshot = await fetchSignedInProfileSnapshot(
    params.userId,
    params.email,
    params.adapterOverride
      ? {
          readProfile: async (uid) => {
            const res = await params.adapterOverride!.findProfileById(uid);
            return {
              data: res.exists ? (res.profile ?? null) : null,
              error: res.error ? { message: res.error, code: res.code } : null,
            };
          },
          readProviderProfile: async (uid) => {
            const res = await params.adapterOverride!.findProviderProfileByUserId(uid);
            return {
              data: res.exists ? (res.providerProfile ?? null) : null,
              error: res.error ? { message: res.error, code: res.code } : null,
            };
          },
        }
      : undefined,
  );

  if (!snapshot || !snapshot.found) {
    return {
      status: 'error',
      message: snapshot?.errorMessage || 'Profil principal introuvable.',
    };
  }
  if (snapshot.accountType !== 'provider') {
    return { status: 'not_provider' };
  }
  if (!snapshot.providerProfileMissing && snapshot.providerProfile) {
    return { status: 'already_present' };
  }

  const res = await finalizeProviderRegistration(
    {
      preferredLanguage: isRegistrationLanguageCode(snapshot.preferredLanguage)
        ? snapshot.preferredLanguage
        : (params.preferredLanguage ?? 'fr'),
      firstName: snapshot.firstName || params.fallbackFirstName || '',
      lastName: snapshot.lastName || params.fallbackLastName || '',
      email: params.email,
      commune: snapshot.commune || params.fallbackCommune || '',
      quartier: snapshot.quartier || params.fallbackNeighborhood || '',
      displayName:
        params.fallbackDisplayName ||
        [snapshot.firstName, snapshot.lastName].filter(Boolean).join(' ') ||
        undefined,
      isFallbackIdentity: true,
    },
    params.adapterOverride,
  );

  if (!res.success) {
    return {
      status: 'error',
      message: res.failure?.message || 'Impossible de créer le profil prestataire manquant.',
    };
  }

  return { status: 'created' };
}



