import type { ClientRouteId } from '../spaces/client/ClientRoutes';
import type { ProviderRouteId } from '../spaces/provider/ProviderRoutes';
import { getNotificationCenterCopy } from '../i18n/locales/pulseNotif25';

export type NotificationCategory =
  | 'messages'
  | 'missions'
  | 'quotes'
  | 'payments'
  | 'comments'
  | 'likes'
  | 'follows'
  | 'verification'
  | 'live'
  | 'general';

export type NotificationRole = 'client' | 'provider';

export type NotificationRealtimeStatus =
  | 'disabled'
  | 'connecting'
  | 'subscribed'
  | 'reconnecting'
  | 'error'
  | 'closed';

export type NotificationKnownPreferenceKey = 'social' | 'payments' | 'live';

export const KNOWN_NOTIFICATION_PREFERENCE_KEYS: readonly NotificationKnownPreferenceKey[] = [
  'social',
  'payments',
  'live',
];

export const NOTIFICATION_PREFERENCE_LABELS: Readonly<
  Record<NotificationKnownPreferenceKey, { title: string; description: string }>
> = {
  social: {
    title: 'Activité sociale',
    description: 'Likes, commentaires, nouveaux abonnés et sessions Live suivies.',
  },
  payments: {
    title: 'Paiements',
    description: 'Confirmations, reçus et mises à jour de paiements.',
  },
  live: {
    title: 'Sessions Live',
    description: 'Démarrages de Live et alertes liées aux diffusions.',
  },
};

export function getNotificationPreferenceLabels(
  language?: string | null,
): Record<NotificationKnownPreferenceKey, { title: string; description: string }> {
  return getNotificationCenterCopy(language ?? 'fr').preferences;
}

export function getNotificationCategoryLabel(
  category: NotificationCategory,
  language?: string | null,
): string {
  return getNotificationCenterCopy(language ?? 'fr').categories[category];
}

export interface NotificationMetadata {
  readonly conversationId?: string | null;
  readonly missionId?: string | null;
  readonly mediaId?: string | null;
  readonly providerId?: string | null;
  readonly liveSessionId?: string | null;
  readonly paymentId?: string | null;
  readonly raw: Readonly<Record<string, unknown>>;
}

export interface AppNotification {
  readonly id: string;
  readonly userId: string;
  readonly title: string;
  readonly message: string;
  readonly category: NotificationCategory;
  readonly rawType: string | null;
  readonly metadata: NotificationMetadata;
  readonly readAt: string | null;
  readonly createdAt: string;
}

export interface NotificationPreferencesRemoteRow {
  readonly userId: string;
  readonly values: Readonly<Record<string, boolean>>;
  readonly availableKeys: readonly string[];
  readonly updatedAt: string | null;
}

export type NotificationNavigationTarget =
  | {
      readonly kind: 'client_route';
      readonly route: ClientRouteId;
      readonly conversationId?: string;
    }
  | {
      readonly kind: 'provider_route';
      readonly route: ProviderRouteId;
      readonly conversationId?: string;
      readonly missionId?: string;
    }
  | {
      readonly kind: 'provider_live';
    }
  | {
      readonly kind: 'provider_sunga_one';
      readonly screen: 'apercu_home' | 'one_verified_mgr';
    };

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidNotificationUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

export const NOTIFICATION_CATEGORY_LABELS: Readonly<Record<NotificationCategory, string>> = {
  messages: 'Messages',
  missions: 'Missions',
  quotes: 'Devis',
  payments: 'Paiements',
  comments: 'Commentaires',
  likes: 'J’aime',
  follows: 'Abonnements',
  verification: 'Vérification',
  live: 'Live',
  general: 'Notification',
};

function readNonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

export function normalizeNotificationCategory(
  rawType?: unknown,
  rawCategory?: unknown,
): NotificationCategory {
  const haystack = `${readNonEmptyString(rawCategory) ?? ''} ${readNonEmptyString(rawType) ?? ''}`
    .trim()
    .toLowerCase();

  if (!haystack) return 'general';
  if (/message|chat|conversation|inbox|(?:^|[\s_-])dm(?:$|[\s_-])/.test(haystack)) {
    return 'messages';
  }
  if (/quote|devis|proposal|proposition|estimate/.test(haystack)) return 'quotes';
  if (/payment|paiement|paid|invoice|facture|receipt|refund|payout|wallet/.test(haystack)) {
    return 'payments';
  }
  if (/mission|booking|request|demande|intervention/.test(haystack)) return 'missions';
  if (/comment|commentaire|reply_comment/.test(haystack)) return 'comments';
  if (/like|aime|reaction|heart|favori/.test(haystack)) return 'likes';
  if (/follow|abonne|subscribe|subscription/.test(haystack)) return 'follows';
  if (/verif|badge|kyc|approval|approved|rejected|document/.test(haystack)) {
    return 'verification';
  }
  if (/(?:^|[\s_-])live(?:$|[\s_-])|stream|broadcast|diffusion/.test(haystack)) return 'live';
  return 'general';
}

function extractMetadata(rawData: unknown): NotificationMetadata {
  const rec = asRecord(rawData);
  return {
    conversationId:
      readNonEmptyString(rec.conversation_id) ?? readNonEmptyString(rec.conversationId),
    missionId: readNonEmptyString(rec.mission_id) ?? readNonEmptyString(rec.missionId),
    mediaId: readNonEmptyString(rec.media_id) ?? readNonEmptyString(rec.mediaId),
    providerId: readNonEmptyString(rec.provider_id) ?? readNonEmptyString(rec.providerId),
    liveSessionId:
      readNonEmptyString(rec.live_session_id) ??
      readNonEmptyString(rec.liveSessionId) ??
      readNonEmptyString(rec.session_id),
    paymentId: readNonEmptyString(rec.payment_id) ?? readNonEmptyString(rec.paymentId),
    raw: rec,
  };
}

/**
 * Convertit de manière défensive une ligne Supabase `public.notifications`
 * en modèle frontend `AppNotification`.
 * Retourne `null` si la ligne ne contient pas d'identifiant ou de `user_id` valide.
 */
export function mapSupabaseNotificationRow(row: unknown): AppNotification | null {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    return null;
  }
  const rec = row as Record<string, unknown>;
  const id = readNonEmptyString(rec.id);
  const userId = readNonEmptyString(rec.user_id) ?? readNonEmptyString(rec.userId);
  if (!id || !userId) return null;

  const rawType =
    readNonEmptyString(rec.type) ??
    readNonEmptyString(rec.event_type) ??
    readNonEmptyString(rec.kind);
  const rawCategory =
    readNonEmptyString(rec.category) ?? readNonEmptyString(rec.notification_category);
  const category = normalizeNotificationCategory(rawType, rawCategory);

  const title =
    readNonEmptyString(rec.title) ??
    readNonEmptyString(rec.subject) ??
    NOTIFICATION_CATEGORY_LABELS[category];

  const message =
    readNonEmptyString(rec.body) ??
    readNonEmptyString(rec.message) ??
    readNonEmptyString(rec.content) ??
    readNonEmptyString(rec.description) ??
    '';

  const metadata = extractMetadata(rec.data ?? rec.metadata ?? rec.payload);

  const createdAt =
    readNonEmptyString(rec.created_at) ??
    readNonEmptyString(rec.createdAt) ??
    new Date().toISOString();

  const readAt =
    readNonEmptyString(rec.read_at) ??
    readNonEmptyString(rec.readAt) ??
    (rec.is_read === true ? createdAt : null);

  return {
    id,
    userId,
    title,
    message,
    category,
    rawType,
    metadata,
    readAt,
    createdAt,
  };
}

/**
 * Résout uniquement des routes existantes et vérifiées de SUNGA.
 * Ne crée ni n'invente jamais une route inexistante.
 */
export function resolveNotificationRoute(
  notification: AppNotification,
  role: NotificationRole,
): NotificationNavigationTarget | null {
  const { category, metadata } = notification;

  if (role === 'client') {
    switch (category) {
      case 'messages':
        return {
          kind: 'client_route',
          route: 'chat',
          ...(metadata.conversationId ? { conversationId: metadata.conversationId } : {}),
        };
      case 'payments':
        // Les paiements client se trouvent dans Paramètres > Paiements (aucune route dédiée de 1er niveau).
        return { kind: 'client_route', route: 'settings' };
      case 'likes':
      case 'comments':
      case 'follows':
        return { kind: 'client_route', route: 'profile' };
      case 'missions':
      case 'quotes':
        // L'espace client n'expose pas de route missions dédiée ; on n'invente pas de route.
        return metadata.conversationId
          ? {
              kind: 'client_route',
              route: 'chat',
              conversationId: metadata.conversationId,
            }
          : null;
      case 'verification':
      case 'live':
      case 'general':
        return null;
      default:
        return null;
    }
  }

  // role === 'provider'
  switch (category) {
    case 'messages':
      return {
        kind: 'provider_route',
        route: 'chat',
        ...(metadata.conversationId ? { conversationId: metadata.conversationId } : {}),
      };
    case 'missions':
    case 'quotes':
      return {
        kind: 'provider_route',
        route: 'missions',
        ...(metadata.missionId ? { missionId: metadata.missionId } : {}),
      };
    case 'payments':
      return { kind: 'provider_route', route: 'services' };
    case 'likes':
    case 'comments':
    case 'follows':
      return { kind: 'provider_route', route: 'profile' };
    case 'verification':
      return { kind: 'provider_sunga_one', screen: 'one_verified_mgr' };
    case 'live':
      return { kind: 'provider_live' };
    case 'general':
      return null;
    default:
      return null;
  }
}
