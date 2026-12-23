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

export interface RegistrationPayload {
  preferredLanguage: RegistrationLanguageCode;
  accountType: AccountType;
  firstName: string;
  lastName: string;
  email: string;
  commune: string;
  quartier: string;
  avatar?: AvatarUploadInput | null;
  existingAvatarPath?: string | null;
  // Champs exclusifs Prestataire
  displayName?: string;
  category?: SupabaseCategoryOption | null;
  bio?: string;
  yearsExperience?: number | null;
  minPrice?: number | null;
  maxPrice?: number | null;
  serviceAreas?: readonly string[];
}

export interface RegistrationFailureStage {
  stage: 'auth' | 'avatar' | 'profile' | 'provider_profile';
  message: string;
}

export interface FinalizeRegistrationResult {
  success: boolean;
  authUserId?: string;
  avatarPath?: string | null;
  avatarPublicUrl?: string | null;
  profileCreated?: boolean;
  providerProfileCreated?: boolean;
  providerServiceCreated?: boolean;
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
  preferredLanguage: RegistrationLanguageCode;
  firstName: string;
  lastName: string;
  commune: string;
  quartier: string;
  avatarPath: string | null;
  avatarPublicUrl: string | null;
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
  findProfileById: (userId: string) => Promise<{ exists: boolean; error?: string }>;
  insertProfile: (
    payload: Record<string, unknown>,
  ) => Promise<{ error?: string; code?: string }>;
  updateProfile: (
    userId: string,
    payload: Record<string, unknown>,
  ) => Promise<{ error?: string; code?: string }>;
  findProviderProfileByUserId: (
    userId: string,
  ) => Promise<{ exists: boolean; error?: string }>;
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
  ) => Promise<{ exists: boolean; error?: string }>;
  insertProviderService: (
    payload: Record<string, unknown>,
  ) => Promise<{ error?: string; code?: string }>;
  listServiceAreas: (
    providerId: string,
  ) => Promise<{ communes: string[]; error?: string }>;
  insertServiceArea: (
    payload: Record<string, unknown>,
  ) => Promise<{ error?: string; code?: string }>;
}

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
        .select('id')
        .eq('id', userId)
        .maybeSingle();
      if (error) {
        return { exists: false, error: error.message };
      }
      return { exists: Boolean(data?.id) };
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
        .select('user_id')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) {
        return { exists: false, error: error.message };
      }
      return { exists: Boolean(data?.user_id) };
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
        return { exists: false, error: error.message };
      }
      return { exists: Boolean(data) };
    },
    insertProviderService: async (payload) => {
      const { error } = await client.from('provider_services').insert(payload);
      return error ? { error: error.message, code: error.code } : {};
    },
    listServiceAreas: async (providerId) => {
      const { data, error } = await client
        .from('service_areas')
        .select('commune')
        .eq('provider_id', providerId);
      if (error) {
        return { communes: [], error: error.message };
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

function isMissingAvatarPathColumnError(message?: string, code?: string): boolean {
  const lower = (message ?? '').toLowerCase();
  return (
    code === 'PGRST204' ||
    (lower.includes('avatar_path') &&
      (lower.includes('column') || lower.includes('schema cache')))
  );
}

export function mapRegistrationError(
  stage: RegistrationFailureStage['stage'],
  rawMessage?: string,
): string {
  const lower = (rawMessage ?? '').toLowerCase();
  if (lower.includes('network') || lower.includes('fetch') || lower.includes('timeout')) {
    return 'Problème de connexion réseau. Vos données sont conservées : vérifiez votre connexion puis réessayez.';
  }
  if (lower.includes('jwt') || lower.includes('expired') || lower.includes('not authenticated')) {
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
  if (stage === 'profile') {
    return 'Échec de création du profil utilisateur. Votre session reste active : cliquez sur Réessayer.';
  }
  if (stage === 'provider_profile') {
    return 'Échec de création du profil prestataire. Votre session reste active : cliquez sur Réessayer.';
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

/**
 * Pipeline idempotent de finalisation de création de compte SUNGA :
 * 1. Vérifie la session authentifiée (`auth.uid()`).
 * 2. Téléverse la photo de profil dans `sunga-avatars` sous `{auth.uid()}/avatar-{uniqueId}.{ext}`.
 * 3. Crée ou met à jour `public.profiles` (sans jamais créer de doublon).
 * 4. Si `account_type = 'provider'`, crée ou met à jour `public.provider_profiles`
 *    avec les statuts sécurisés initiaux (`pending`, `is_visible = false`, `unverified`).
 * 5. Relie le service initial (`public.provider_services`) et les zones (`public.service_areas`)
 *    sans créer de doublon ni inventer de données.
 */
export async function finalizeSungaRegistration(
  payload: RegistrationPayload,
  adapterOverride?: RegistrationBackendAdapter,
): Promise<FinalizeRegistrationResult> {
  const warnings: string[] = [];

  let adapter = adapterOverride;
  if (!adapter) {
    if (!isSupabaseConfigured()) {
      return {
        success: false,
        warnings,
        failure: {
          stage: 'auth',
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
          message: mapRegistrationError('avatar', uploadRes.error),
        },
      };
    }
    avatarPath = uploadRes.path;
  }

  const avatarPublicUrl = avatarPath ? adapter.getAvatarPublicUrl(avatarPath) : null;

  // 3. Création / mise à jour idempotente dans public.profiles
  const existingProfile = await adapter.findProfileById(userId);
  if (existingProfile.error) {
    return {
      success: false,
      authUserId: userId,
      avatarPath,
      avatarPublicUrl,
      warnings,
      failure: {
        stage: 'profile',
        message: mapRegistrationError('profile', existingProfile.error),
      },
    };
  }

  const baseProfileFields: Record<string, unknown> = {
    first_name: payload.firstName.trim(),
    last_name: payload.lastName.trim(),
    city: 'Kinshasa',
    commune: payload.commune.trim() || null,
    neighborhood: payload.quartier.trim() || null,
    account_type: payload.accountType,
    preferred_language: payload.preferredLanguage,
    updated_at: new Date().toISOString(),
  };

  const withAvatarFields: Record<string, unknown> = {
    ...baseProfileFields,
    avatar_path: avatarPath,
  };

  const resolvedEmail = (payload.email || sessionEmail || '').trim().toLowerCase();
  const insertProfilePayload: Record<string, unknown> = {
    id: userId,
    ...(resolvedEmail ? { email: resolvedEmail } : {}),
    ...withAvatarFields,
  };

  let profileRes = existingProfile.exists
    ? await adapter.updateProfile(userId, withAvatarFields)
    : await adapter.insertProfile(insertProfilePayload);

  // Si la migration ajoutant profiles.avatar_path n'est pas encore appliquée côté Supabase,
  // réessayer sans avatar_path tout en conservant le chemin dans provider_profiles et en informant l'équipe.
  if (
    profileRes.error &&
    isMissingAvatarPathColumnError(profileRes.error, profileRes.code)
  ) {
    warnings.push(
      'La colonne public.profiles.avatar_path nécessite l’application de la migration SQL préparée pour enregistrer la photo des clients directement dans profiles.',
    );
    const fallbackInsertPayload: Record<string, unknown> = {
      id: userId,
      ...(resolvedEmail ? { email: resolvedEmail } : {}),
      ...baseProfileFields,
    };
    profileRes = existingProfile.exists
      ? await adapter.updateProfile(userId, baseProfileFields)
      : await adapter.insertProfile(fallbackInsertPayload);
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
        message: mapRegistrationError('profile', profileRes.error),
      },
    };
  }

  // Si le compte est client, on s'arrête ici (jamais de provider_profiles pour un client)
  if (payload.accountType === 'client') {
    return {
      success: true,
      authUserId: userId,
      avatarPath,
      avatarPublicUrl,
      profileCreated: true,
      providerProfileCreated: false,
      providerServiceCreated: false,
      serviceAreasCount: 0,
      warnings,
    };
  }

  // 4. Création / mise à jour idempotente dans public.provider_profiles
  const existingProvider = await adapter.findProviderProfileByUserId(userId);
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
        message: mapRegistrationError('provider_profile', existingProvider.error),
      },
    };
  }

  const mainProfession = payload.category?.name?.trim() || '';
  const providerInsertPayload: Record<string, unknown> = {
    user_id: userId,
    display_name: (payload.displayName ?? `${payload.firstName} ${payload.lastName}`).trim(),
    ...(mainProfession ? { main_profession: mainProfession } : {}),
    bio: payload.bio?.trim() ? payload.bio.trim() : null,
    years_experience:
      typeof payload.yearsExperience === 'number' ? payload.yearsExperience : null,
    avatar_path: avatarPath,
    min_price: typeof payload.minPrice === 'number' ? payload.minPrice : null,
    max_price: typeof payload.maxPrice === 'number' ? payload.maxPrice : null,
    currency: 'CDF',
    city: 'Kinshasa',
    commune: payload.commune.trim(),
    neighborhood: payload.quartier.trim(),
    is_visible: false,
    account_status: 'pending',
    verification_badge_status: 'unverified',
  };

  // En cas de reprise/mise à jour, ne jamais écraser ni élever account_status / is_visible / verification_badge_status
  const providerUpdatePayload: Record<string, unknown> = {
    display_name: providerInsertPayload.display_name,
    ...(mainProfession ? { main_profession: mainProfession } : {}),
    bio: providerInsertPayload.bio,
    years_experience: providerInsertPayload.years_experience,
    avatar_path: providerInsertPayload.avatar_path,
    min_price: providerInsertPayload.min_price,
    max_price: providerInsertPayload.max_price,
    currency: 'CDF',
    city: 'Kinshasa',
    commune: providerInsertPayload.commune,
    neighborhood: providerInsertPayload.neighborhood,
  };

  const providerRes = existingProvider.exists
    ? await adapter.updateProviderProfile(userId, providerUpdatePayload)
    : await adapter.insertProviderProfile(providerInsertPayload);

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
        message: mapRegistrationError('provider_profile', providerRes.error),
      },
    };
  }

  // 5. Enregistrement idempotent dans public.provider_services (sans inventer de données ni doublonner)
  let providerServiceCreated = false;
  let deferredCategory: SupabaseCategoryOption | null = null;
  if (payload.category?.id) {
    const existingService = await adapter.findProviderService(userId, payload.category.id);
    if (existingService.exists) {
      providerServiceCreated = true;
    } else if (!existingService.error) {
      const insertServiceRes = await adapter.insertProviderService({
        provider_id: userId,
        category_id: payload.category.id,
        title: payload.category.name,
        description: payload.bio?.trim() || null,
        min_price: typeof payload.minPrice === 'number' ? payload.minPrice : null,
        max_price: typeof payload.maxPrice === 'number' ? payload.maxPrice : null,
        currency: 'CDF',
        is_active: true,
      });

      if (!insertServiceRes.error) {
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
        if (!areaRes.error) {
          serviceAreasCount += 1;
        }
      }
    }
  }

  return {
    success: true,
    authUserId: userId,
    avatarPath,
    avatarPublicUrl,
    profileCreated: true,
    providerProfileCreated: true,
    providerServiceCreated,
    serviceAreasCount,
    deferredCategory,
    warnings,
  };
}

/**
 * Charge le profil réel de l'utilisateur connecté depuis public.profiles et public.provider_profiles.
 */
export async function fetchSignedInProfileSnapshot(
  userId: string,
  fallbackEmail = '',
): Promise<SignedInProfileSnapshot | null> {
  if (!isSupabaseConfigured()) return null;
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const { data: profileRow, error: profileErr } = await client
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (profileErr || !profileRow) {
      return null;
    }

    const row = profileRow as Record<string, unknown>;
    const accountType: AccountType =
      row.account_type === 'provider' ? 'provider' : 'client';
    const rawLang = String(row.preferred_language ?? 'fr');
    const preferredLanguage: RegistrationLanguageCode = isRegistrationLanguageCode(rawLang)
      ? rawLang
      : 'fr';

    let providerRow: Record<string, unknown> | null = null;
    if (accountType === 'provider') {
      const { data: pData } = await client
        .from('provider_profiles')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      if (pData) {
        providerRow = pData as Record<string, unknown>;
      }
    }

    const rawAvatarPath =
      (row.avatar_path ? String(row.avatar_path) : null) ??
      (providerRow?.avatar_path ? String(providerRow.avatar_path) : null);

    return {
      found: true,
      authUserId: userId,
      email: fallbackEmail,
      accountType,
      preferredLanguage,
      firstName: String(row.first_name ?? ''),
      lastName: String(row.last_name ?? ''),
      commune: String(row.commune ?? 'Gombe'),
      quartier: String(row.neighborhood ?? ''),
      avatarPath: rawAvatarPath,
      avatarPublicUrl: getSungaAvatarPublicUrl(rawAvatarPath),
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
            isVisible: Boolean(providerRow.is_visible),
            accountStatus: String(providerRow.account_status ?? 'pending'),
            verificationBadgeStatus: String(
              providerRow.verification_badge_status ?? 'unverified',
            ),
          }
        : null,
    };
  } catch {
    return null;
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
  displayName?: string;
  category?: SupabaseCategoryOption | null;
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
    displayName: draft.displayName?.trim(),
    category: draft.category ?? null,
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
      commune: draft.commune,
      quartier: draft.quartier,
      avatar,
      displayName: draft.displayName,
      category: draft.category ?? null,
      bio: draft.bio,
      yearsExperience: draft.yearsExperience ?? null,
      minPrice: draft.minPrice ?? null,
      maxPrice: draft.maxPrice ?? null,
      serviceAreas: draft.serviceAreas ?? [],
    };
  }

  const meta = params.userMetadata ?? {};
  const rawLang =
    typeof meta.preferred_language === 'string' ? meta.preferred_language : 'fr';
  const accountType: AccountType =
    meta.account_type === 'provider' ? 'provider' : 'client';
  const firstName =
    typeof meta.first_name === 'string' && meta.first_name.trim()
      ? meta.first_name.trim()
      : params.email.split('@')[0] || 'Utilisateur';
  const lastName =
    typeof meta.last_name === 'string' && meta.last_name.trim()
      ? meta.last_name.trim()
      : 'SUNGA';

  return {
    preferredLanguage: isRegistrationLanguageCode(rawLang) ? rawLang : 'fr',
    accountType,
    firstName,
    lastName,
    email: params.email,
    commune: typeof meta.commune === 'string' ? meta.commune : '',
    quartier: typeof meta.quartier === 'string' ? meta.quartier : '',
    displayName:
      accountType === 'provider'
        ? typeof meta.display_name === 'string' && meta.display_name.trim()
          ? meta.display_name.trim()
          : `${firstName} ${lastName}`
        : undefined,
  };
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

  const profileUpdate = await adapter.updateProfile(params.userId, {
    avatar_path: avatarPath,
  });
  if (
    profileUpdate.error &&
    !isMissingAvatarPathColumnError(profileUpdate.error, profileUpdate.code)
  ) {
    return {
      success: false,
      errorMessage: mapRegistrationError('profile', profileUpdate.error),
    };
  }

  await adapter.updateProviderProfile(params.userId, {
    avatar_path: avatarPath,
  }).catch(() => {});

  return {
    success: true,
    avatarPath,
    avatarPublicUrl,
  };
}

