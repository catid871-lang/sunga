import {
  formatS1DualPrice,
  getOfferByCode,
  S1_FIXED_USD_TO_FC_RATE,
  S1_ORDER_STATUS_LABELS,
  S1_REFERENCE_CATALOG,
  S1_VERIFICATION_STATUS_LABELS,
  S1AbsenceSettingsRecord,
  S1CatalogOffer,
  S1EntitlementRecord,
  S1NotificationEventType,
  S1NotificationItem,
  S1OfferCode,
  S1OrderRecord,
  S1OrderStatus,
  S1VerificationRequestRecord,
  S1VerificationStatus,
} from '../utils/sungaOneRules';
import { getActiveSupabaseSession, getSupabaseClient, isSupabaseConfigured } from './supabaseClient';

export interface S1BackendSnapshot {
  isConnected: boolean;
  isAuthenticated: boolean;
  userId: string | null;
  userEmail: string | null;
  configError?: string;
  catalogSource?: 'backend' | 'reference_readonly';
  missingDependencies?: readonly string[];
  errors?: Readonly<Record<string, string>>;
  catalog: readonly S1CatalogOffer[];
  orders: readonly S1OrderRecord[];
  entitlements: readonly S1EntitlementRecord[];
  absenceSettings: S1AbsenceSettingsRecord;
  verificationRequest: S1VerificationRequestRecord;
  notifications: readonly S1NotificationItem[];
}

export interface CreateS1OrderInput {
  offerCode: S1OfferCode;
  currency: 'USD' | 'FC';
  targetContentId?: string;
  targetContentTitle?: string;
  idempotencyKey: string;
}

export interface CreateS1OrderResult {
  success: boolean;
  order?: S1OrderRecord;
  errorMessage?: string;
  requiresConfiguration?: boolean;
  requiresAuth?: boolean;
}

export interface SaveAbsenceResult {
  success: boolean;
  settings?: S1AbsenceSettingsRecord;
  errorMessage?: string;
  warningMessage?: string;
}

export const CONFIRMED_S1_ABSENCE_SETTINGS_COLUMNS = [
  'user_id',
  'enabled',
  'message',
  'schedule_start',
  'schedule_end',
  'updated_at',
] as const;

export const S1_ABSENCE_SETTINGS_SELECT_COLUMNS =
  'user_id, enabled, message, schedule_start, schedule_end, updated_at';

export function mapS1AbsenceSettingsRow(
  row: Record<string, unknown> | null | undefined,
): S1AbsenceSettingsRecord {
  if (!row) {
    return { ...DEFAULT_ABSENCE_SETTINGS };
  }
  const scheduleStart = row.schedule_start ? String(row.schedule_start) : null;
  const scheduleEnd = row.schedule_end ? String(row.schedule_end) : null;
  return {
    enabled: Boolean(row.enabled),
    message: String(row.message ?? ''),
    scheduleStart,
    scheduleEnd,
    availableFrom: scheduleStart,
    availableUntil: scheduleEnd,
    updatedAt: row.updated_at ? String(row.updated_at) : null,
  };
}

export interface S1AbsenceUpsertClient {
  from: (table: string) => {
    upsert: (
      values: Record<string, unknown>,
      options: { onConflict: string },
    ) => {
      select: (columns?: string) => {
        single: () => Promise<{
          data: Record<string, unknown> | null;
          error: { message: string; code?: string } | null;
        }>;
      };
    };
  };
}

function isMissingBackendRelationError(error?: { message?: string; code?: string } | null): boolean {
  if (!error) return false;
  const code = String(error.code ?? '');
  const lower = String(error.message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    lower.includes('does not exist') ||
    lower.includes('could not find the table') ||
    lower.includes('schema cache')
  );
}

export interface SubmitVerificationInput {
  professionalName: string;
  mainActivity: string;
  description: string;
  identityFile?: File | null;
  tradeProofFile?: File | null;
  identityDocumentLabel?: string;
  tradeProofLabel?: string;
  additionalInfo?: string;
}

export interface SubmitVerificationResult {
  success: boolean;
  request?: S1VerificationRequestRecord;
  errorMessage?: string;
}

const DEFAULT_ABSENCE_SETTINGS: S1AbsenceSettingsRecord = {
  enabled: false,
  message: '',
  scheduleStart: null,
  scheduleEnd: null,
  availableFrom: null,
  availableUntil: null,
  updatedAt: null,
};

const DEFAULT_VERIFICATION_REQUEST: S1VerificationRequestRecord = {
  status: 'not_submitted',
  professionalName: '',
  mainActivity: '',
  description: '',
};

function mapOrderStatus(raw: unknown): S1OrderStatus {
  const s = String(raw || '').toLowerCase();
  if (s in S1_ORDER_STATUS_LABELS) {
    return s as S1OrderStatus;
  }
  if (s === 'paid' || s === 'confirmed') return 'payment_confirmed';
  if (s === 'pending') return 'pending_payment';
  if (s === 'canceled') return 'cancelled';
  return 'pending_payment';
}

function mapVerificationStatus(raw: unknown): S1VerificationStatus {
  const s = String(raw || '').toLowerCase();
  if (s in S1_VERIFICATION_STATUS_LABELS) {
    return s as S1VerificationStatus;
  }
  if (s === 'pending' || s === 'in_progress') return 'pending_review';
  return 'not_submitted';
}

function mapOfferCode(raw: unknown): S1OfferCode {
  const s = String(raw || '').toLowerCase();
  if (s === 'one_product' || s === 'one_verified' || s === 'one_zralala') {
    return s;
  }
  return 'one_product';
}

function mapPaymentEventToNotification(row: Record<string, unknown>): S1NotificationItem {
  const rawType = String(row.event_type ?? row.type ?? 'order_created');
  const eventMap: Record<string, S1NotificationEventType> = {
    order_created: 'order_created',
    payment_confirmed: 'payment_confirmed',
    entitlement_activated: 'entitlement_activated',
    promotion_started: 'promotion_started',
    promotion_expired: 'promotion_expired',
    verification_received: 'verification_received',
    verification_approved: 'verification_approved',
    verification_rejected: 'verification_rejected',
    subscription_expiring: 'subscription_expiring',
    absence_configured: 'absence_configured',
  };
  const eventType = eventMap[rawType] ?? 'order_created';
  return {
    id: String(row.id ?? `evt-${Date.now()}`),
    eventType,
    title: String(row.title ?? `Événement SUNGA ONE (${rawType})`),
    body: String(
      row.description ??
        row.message ??
        `Mise à jour enregistrée par le backend pour l'événement ${rawType}.`,
    ),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    isRead: Boolean(row.is_read ?? false),
  };
}

/**
 * Charge le catalogue public (`s1_public_catalog`) et, si l'utilisateur est connecté,
 * ses commandes (`s1_orders`), avantages (`my_s1_entitlements`), paramètres d'absence (`s1_absence_settings`)
 * et événements de paiement (`s1_payment_events`).
 */
export async function fetchSungaOneSnapshot(): Promise<S1BackendSnapshot> {
  if (!isSupabaseConfigured()) {
    return {
      isConnected: false,
      isAuthenticated: false,
      userId: null,
      userEmail: null,
      configError:
        "Configuration Supabase incomplète : la variable d'environnement publique VITE_SUPABASE_ANON_KEY n'est pas encore définie. Les prix affichés proviennent du catalogue de référence en lecture seule sans connexion active ni simulation de paiement.",
      catalogSource: 'reference_readonly',
      missingDependencies: [],
      errors: {},
      catalog: S1_REFERENCE_CATALOG,
      orders: [],
      entitlements: [],
      absenceSettings: DEFAULT_ABSENCE_SETTINGS,
      verificationRequest: DEFAULT_VERIFICATION_REQUEST,
      notifications: [],
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return {
      isConnected: false,
      isAuthenticated: false,
      userId: null,
      userEmail: null,
      configError: 'Client Supabase indisponible.',
      catalogSource: 'reference_readonly',
      missingDependencies: [],
      errors: {},
      catalog: S1_REFERENCE_CATALOG,
      orders: [],
      entitlements: [],
      absenceSettings: DEFAULT_ABSENCE_SETTINGS,
      verificationRequest: DEFAULT_VERIFICATION_REQUEST,
      notifications: [],
    };
  }

  const errors: Record<string, string> = {};
  const missingDependencies: string[] = [];

  // 1. Catalogue public via la vue s1_public_catalog (absente des migrations locales)
  let catalog: readonly S1CatalogOffer[] = S1_REFERENCE_CATALOG;
  let catalogSource: 'backend' | 'reference_readonly' = 'reference_readonly';
  const catalogRes = await client.from('s1_public_catalog').select('*');
  if (catalogRes.error) {
    errors.s1_public_catalog = catalogRes.error.message;
    if (isMissingBackendRelationError(catalogRes.error)) {
      missingDependencies.push('s1_public_catalog');
    }
  } else if (Array.isArray(catalogRes.data) && catalogRes.data.length > 0) {
    catalogSource = 'backend';
    catalog = catalogRes.data.map((row: Record<string, unknown>) => {
      const code = mapOfferCode(row.offer_code ?? row.code ?? row.slug);
      const ref = getOfferByCode(code);
      const priceUsd = Number(row.price_usd ?? ref.priceUsd);
      const priceFc = Number(
        row.price_fc ?? Math.round(priceUsd * S1_FIXED_USD_TO_FC_RATE),
      );
      return {
        ...ref,
        name: String(row.name ?? row.title ?? ref.name),
        priceUsd,
        priceFc,
        exchangeRate: Number(row.exchange_rate ?? S1_FIXED_USD_TO_FC_RATE),
        durationHours: Number(row.duration_hours ?? ref.durationHours),
        durationLabel: String(row.duration_label ?? ref.durationLabel),
        description: String(row.description ?? ref.description),
        source: 'backend' as const,
      };
    });
  }

  // 2. Session authentifiée existante
  const session = await getActiveSupabaseSession();
  if (!session?.user) {
    return {
      isConnected: true,
      isAuthenticated: false,
      userId: null,
      userEmail: null,
      catalogSource,
      missingDependencies,
      errors,
      catalog,
      orders: [],
      entitlements: [],
      absenceSettings: DEFAULT_ABSENCE_SETTINGS,
      verificationRequest: DEFAULT_VERIFICATION_REQUEST,
      notifications: [],
    };
  }

  const userId = session.user.id;

  // 3. Requêtes parallèles protégées par RLS sur les tables et vues SUNGA ONE
  const [ordersRes, entitlementsRes, absenceRes, eventsRes] = await Promise.all([
    client
      .from('s1_orders')
      .select('*')
      .order('created_at', { ascending: false }),
    client
      .from('my_s1_entitlements')
      .select('*'),
    client
      .from('s1_absence_settings')
      .select(S1_ABSENCE_SETTINGS_SELECT_COLUMNS)
      .eq('user_id', userId)
      .maybeSingle(),
    client
      .from('s1_payment_events')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(30),
  ]);

  if (ordersRes.error) {
    errors.s1_orders = ordersRes.error.message;
    if (isMissingBackendRelationError(ordersRes.error)) {
      missingDependencies.push('s1_orders');
    }
  }
  if (entitlementsRes.error) {
    errors.my_s1_entitlements = entitlementsRes.error.message;
    if (isMissingBackendRelationError(entitlementsRes.error)) {
      missingDependencies.push('my_s1_entitlements');
    }
  }
  if (absenceRes.error) {
    errors.s1_absence_settings = absenceRes.error.message;
    if (isMissingBackendRelationError(absenceRes.error)) {
      missingDependencies.push('s1_absence_settings');
    }
  }
  if (eventsRes.error) {
    errors.s1_payment_events = eventsRes.error.message;
    if (isMissingBackendRelationError(eventsRes.error)) {
      missingDependencies.push('s1_payment_events');
    }
  }

  const orders: S1OrderRecord[] = !ordersRes.error && Array.isArray(ordersRes.data)
    ? ordersRes.data.map((r: Record<string, unknown>) => {
        const offerCode = mapOfferCode(r.offer_code ?? r.product_code);
        const ref = getOfferByCode(offerCode, catalog);
        return {
          id: String(r.id),
          orderReference: String(r.order_reference ?? r.reference ?? r.id),
          offerCode,
          offerName: String(r.offer_name ?? ref.name),
          amountUsd: Number(r.amount_usd ?? ref.priceUsd),
          amountFc: Number(r.amount_fc ?? ref.priceFc),
          currency: (String(r.currency ?? 'USD').toUpperCase() === 'FC' ? 'FC' : 'USD'),
          appliedExchangeRate: Number(r.exchange_rate ?? S1_FIXED_USD_TO_FC_RATE),
          durationLabel: String(r.duration_label ?? ref.durationLabel),
          status: mapOrderStatus(r.status),
          createdAt: String(r.created_at ?? ''),
          activatedAt: r.activated_at ? String(r.activated_at) : null,
          expiresAt: r.expires_at ? String(r.expires_at) : null,
          targetContentId: r.target_content_id ? String(r.target_content_id) : null,
          targetContentTitle: r.target_content_title ? String(r.target_content_title) : null,
        };
      })
    : [];

  const entitlements: S1EntitlementRecord[] = Array.isArray(entitlementsRes.data)
    ? entitlementsRes.data.map((r: Record<string, unknown>) => {
        const offerCode = mapOfferCode(r.offer_code ?? r.product_code);
        const ref = getOfferByCode(offerCode, catalog);
        const rawType = String(r.entitlement_type ?? r.type ?? '');
        let entitlementType: S1EntitlementRecord['entitlementType'] = 'promotion';
        if (rawType === 'verification' || offerCode === 'one_verified') {
          entitlementType = 'verification';
        } else if (rawType === 'zralala' || offerCode === 'one_zralala') {
          entitlementType = 'zralala';
        } else if (rawType === 'absence_message') {
          entitlementType = 'absence_message';
        }
        const rawStatus = String(r.status ?? 'expired').toLowerCase();
        const status: S1EntitlementRecord['status'] =
          rawStatus === 'active' ||
          rawStatus === 'pending' ||
          rawStatus === 'expired' ||
          rawStatus === 'revoked'
            ? rawStatus
            : 'expired';
        return {
          id: String(r.id),
          offerCode,
          offerName: String(r.offer_name ?? ref.name),
          entitlementType,
          status,
          startsAt: r.starts_at ? String(r.starts_at) : null,
          expiresAt: r.expires_at ? String(r.expires_at) : null,
          sourceOrderId: r.order_id ? String(r.order_id) : null,
          targetContentId: r.target_content_id ? String(r.target_content_id) : null,
          targetContentTitle: r.target_content_title ? String(r.target_content_title) : null,
        };
      })
    : [];

  const absenceSettings: S1AbsenceSettingsRecord =
    !absenceRes.error && absenceRes.data
      ? mapS1AbsenceSettingsRow(absenceRes.data as Record<string, unknown>)
      : { ...DEFAULT_ABSENCE_SETTINGS };

  // Statut de vérification (s'il existe sur la table/vue dédiée — absente des migrations locales)
  let verificationRequest = DEFAULT_VERIFICATION_REQUEST;
  const verifRes = await client
    .from('s1_verification_requests')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (verifRes.error) {
    errors.s1_verification_requests = verifRes.error.message;
    if (isMissingBackendRelationError(verifRes.error)) {
      missingDependencies.push('s1_verification_requests');
    }
  } else if (verifRes.data) {
    verificationRequest = {
      id: String(verifRes.data.id),
      status: mapVerificationStatus(verifRes.data.status),
      professionalName: String(verifRes.data.professional_name ?? ''),
      mainActivity: String(verifRes.data.main_activity ?? ''),
      description: String(verifRes.data.description ?? ''),
      identityDocumentPath: verifRes.data.identity_document_path
        ? String(verifRes.data.identity_document_path)
        : null,
      tradeProofPath: verifRes.data.trade_proof_path
        ? String(verifRes.data.trade_proof_path)
        : null,
      additionalInfo: verifRes.data.additional_info
        ? String(verifRes.data.additional_info)
        : null,
      submittedAt: verifRes.data.created_at ? String(verifRes.data.created_at) : null,
      reviewedAt: verifRes.data.reviewed_at ? String(verifRes.data.reviewed_at) : null,
      adminComment: verifRes.data.admin_comment ? String(verifRes.data.admin_comment) : null,
    };
  }

  const notifications: S1NotificationItem[] = !eventsRes.error && Array.isArray(eventsRes.data)
    ? eventsRes.data.map(mapPaymentEventToNotification)
    : [];

  return {
    isConnected: true,
    isAuthenticated: true,
    userId,
    userEmail: session.user.email ?? null,
    catalogSource,
    missingDependencies,
    errors,
    catalog,
    orders,
    entitlements,
    absenceSettings,
    verificationRequest,
    notifications,
  };
}

/**
 * Crée une commande exclusivement via la fonction RPC backend (jamais d'insert direct dans s1_orders).
 * Le prix et le taux de change sont déterminés par le backend à partir du catalogue officiel.
 */
export async function createSungaOneOrder(
  input: CreateS1OrderInput,
): Promise<CreateS1OrderResult> {
  if (!isSupabaseConfigured()) {
    return {
      success: false,
      requiresConfiguration: true,
      errorMessage:
        "Connexion Supabase non configurée (clé publique VITE_SUPABASE_ANON_KEY manquante). Impossible de créer une commande serveur sans connexion active.",
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return {
      success: false,
      requiresConfiguration: true,
      errorMessage: 'Client Supabase indisponible.',
    };
  }

  const session = await getActiveSupabaseSession();
  if (!session?.user) {
    return {
      success: false,
      requiresAuth: true,
      errorMessage:
        'Session authentifiée requise. Connectez-vous avec votre compte SUNGA pour enregistrer une commande.',
    };
  }

  try {
    const rpcPayload = {
      p_offer_code: input.offerCode,
      p_currency: input.currency,
      p_target_content_id: input.targetContentId ?? null,
      p_target_content_title: input.targetContentTitle ?? null,
      p_idempotency_key: input.idempotencyKey,
    };

    const { data, error } = await client.rpc('create_s1_order', rpcPayload);
    if (error) {
      return {
        success: false,
        errorMessage: `Erreur serveur lors de la création de la commande (${error.message}). Vérifiez la signature de la fonction RPC déployée sur Supabase.`,
      };
    }

    const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
    if (!row) {
      return {
        success: false,
        errorMessage: 'Réponse vide du serveur lors de la création de commande.',
      };
    }

    const ref = getOfferByCode(input.offerCode);
    return {
      success: true,
      order: {
        id: String(row.id ?? row.order_id ?? ''),
        orderReference: String(row.order_reference ?? row.reference ?? row.id ?? ''),
        offerCode: input.offerCode,
        offerName: ref.name,
        amountUsd: Number(row.amount_usd ?? ref.priceUsd),
        amountFc: Number(row.amount_fc ?? ref.priceFc),
        currency: input.currency,
        appliedExchangeRate: Number(row.exchange_rate ?? S1_FIXED_USD_TO_FC_RATE),
        durationLabel: ref.durationLabel,
        status: mapOrderStatus(row.status ?? 'pending_payment'),
        createdAt: String(row.created_at ?? new Date().toISOString()),
        targetContentId: input.targetContentId ?? null,
        targetContentTitle: input.targetContentTitle ?? null,
      },
    };
  } catch (err) {
    return {
      success: false,
      errorMessage:
        err instanceof Error
          ? `Erreur réseau : ${err.message}`
          : 'Erreur réseau lors de la création de commande.',
    };
  }
}

/**
 * Enregistre les paramètres du message d'absence dans `s1_absence_settings`
 * en utilisant strictement les colonnes confirmées du schéma Supabase distant :
 * `user_id`, `enabled`, `message`, `schedule_start`, `schedule_end`, `updated_at`.
 */
export async function saveAbsenceSettingsWithClient(
  client: S1AbsenceUpsertClient,
  userId: string,
  settings: S1AbsenceSettingsRecord,
): Promise<SaveAbsenceResult> {
  const scheduleStart =
    String(settings.scheduleStart ?? settings.availableFrom ?? '').trim() || null;
  const scheduleEnd =
    String(settings.scheduleEnd ?? settings.availableUntil ?? '').trim() || null;

  const { data, error } = await client
    .from('s1_absence_settings')
    .upsert(
      {
        user_id: userId,
        enabled: Boolean(settings.enabled),
        message: settings.message.trim(),
        schedule_start: scheduleStart,
        schedule_end: scheduleEnd,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    )
    .select(S1_ABSENCE_SETTINGS_SELECT_COLUMNS)
    .single();

  if (error || !data) {
    return {
      success: false,
      errorMessage: `Enregistrement refusé par le serveur : ${error?.message ?? 'réponse vide'}`,
    };
  }

  return {
    success: true,
    settings: mapS1AbsenceSettingsRow(data),
  };
}

export async function saveAbsenceSettings(
  settings: S1AbsenceSettingsRecord,
): Promise<SaveAbsenceResult> {
  if (!isSupabaseConfigured()) {
    return {
      success: false,
      errorMessage:
        "Configuration Supabase requise (VITE_SUPABASE_ANON_KEY) pour enregistrer vos paramètres d'absence sur le serveur.",
    };
  }

  const client = getSupabaseClient();
  const session = await getActiveSupabaseSession();
  if (!client || !session?.user) {
    return {
      success: false,
      errorMessage: 'Vous devez être connecté avec un compte Prestataire authentifié.',
    };
  }

  return saveAbsenceSettingsWithClient(
    client as unknown as S1AbsenceUpsertClient,
    session.user.id,
    settings,
  );
}

/**
 * Bucket privé actuellement configuré dans le dépôt & les migrations Supabase
 * pour les pièces justificatives du badge bleu (jamais exposé publiquement).
 * Note : si le backend distant renomme ce bucket en `sunga-verification-private`,
 * mettre à jour cette constante uniquement après migration SQL validée.
 */
export const VERIFICATION_DOCS_BUCKET_NAME = 's1-verification-docs';

/**
 * Soumet une demande de vérification ONE VERIFIED avec upload sécurisé des pièces
 * dans le bucket privé prévu à cet effet (jamais rendu public).
 */
export async function submitVerificationDossier(
  input: SubmitVerificationInput,
): Promise<SubmitVerificationResult> {
  if (!isSupabaseConfigured()) {
    return {
      success: false,
      errorMessage:
        "Configuration Supabase requise (VITE_SUPABASE_ANON_KEY) pour téléverser vos justificatifs dans le stockage privé.",
    };
  }

  const client = getSupabaseClient();
  const session = await getActiveSupabaseSession();
  if (!client || !session?.user) {
    return {
      success: false,
      errorMessage: 'Session authentifiée requise pour soumettre vos documents privés.',
    };
  }

  const uid = session.user.id;
  let identityPath: string | null = null;
  let tradeProofPath: string | null = null;

  try {
    if (input.identityFile) {
      const safeName = input.identityFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `${uid}/identity_${Date.now()}_${safeName}`;
      const uploadRes = await client.storage
        .from(VERIFICATION_DOCS_BUCKET_NAME)
        .upload(path, input.identityFile, { upsert: true });
      if (uploadRes.error) {
        return {
          success: false,
          errorMessage: `Échec de l'envoi de la pièce d'identité : ${uploadRes.error.message}`,
        };
      }
      identityPath = uploadRes.data.path;
    }

    if (input.tradeProofFile) {
      const safeName = input.tradeProofFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `${uid}/trade_${Date.now()}_${safeName}`;
      const uploadRes = await client.storage
        .from(VERIFICATION_DOCS_BUCKET_NAME)
        .upload(path, input.tradeProofFile, { upsert: true });
      if (uploadRes.error) {
        return {
          success: false,
          errorMessage: `Échec de l'envoi du justificatif de métier : ${uploadRes.error.message}`,
        };
      }
      tradeProofPath = uploadRes.data.path;
    }

    const { data, error } = await client.rpc('submit_s1_verification', {
      p_professional_name: input.professionalName.trim(),
      p_main_activity: input.mainActivity.trim(),
      p_description: input.description.trim(),
      p_identity_document_path: identityPath ?? input.identityDocumentLabel ?? null,
      p_trade_proof_path: tradeProofPath ?? input.tradeProofLabel ?? null,
      p_additional_info: input.additionalInfo?.trim() || null,
    });

    if (error) {
      return {
        success: false,
        errorMessage: `Erreur lors de la soumission au backend : ${error.message}`,
      };
    }

    const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
    return {
      success: true,
      request: {
        id: row?.id ? String(row.id) : undefined,
        status: 'pending_review',
        professionalName: input.professionalName.trim(),
        mainActivity: input.mainActivity.trim(),
        description: input.description.trim(),
        identityDocumentPath: identityPath,
        tradeProofPath: tradeProofPath,
        additionalInfo: input.additionalInfo?.trim() || null,
        submittedAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    return {
      success: false,
      errorMessage:
        err instanceof Error ? err.message : 'Erreur réseau lors du dépôt du dossier.',
    };
  }
}

export function buildCatalogPriceSummary(offer: S1CatalogOffer): string {
  return `${offer.name} — ${formatS1DualPrice(offer)} (${offer.durationLabel})`;
}
