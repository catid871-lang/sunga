import {
  AppNotification,
  isValidNotificationUuid,
  KNOWN_NOTIFICATION_PREFERENCE_KEYS,
  mapSupabaseNotificationRow,
  NotificationPreferencesRemoteRow,
} from './notificationTypes';

export const NOTIFICATIONS_TABLE = 'notifications';
export const NOTIFICATION_PREFERENCES_TABLE = 'notification_preferences';

export type NotificationResultStatus = 'ok' | 'unconfigured' | 'error';

export interface NotificationServiceResult<T> {
  readonly status: NotificationResultStatus;
  readonly data: T;
  readonly error: string | null;
}

export interface NotificationPreferencesLoadResult {
  readonly status: NotificationResultStatus;
  readonly data: NotificationPreferencesRemoteRow | null;
  readonly hasRemoteRow: boolean;
  readonly error: string | null;
}

/**
 * Interface minimale et injectable compatible avec `@supabase/supabase-js`.
 * Permet des tests unitaires déterministes sans appel réseau ni faux backend.
 */
export interface SupabaseNotificationsClientLike {
  from: (table: string) => any;
}

const IGNORED_PREFERENCE_COLUMNS = new Set([
  'id',
  'user_id',
  'created_at',
  'updated_at',
  'inserted_at',
]);

function formatSupabaseError(error: unknown, fallback: string): string {
  if (!error) return fallback;
  if (typeof error === 'string') return error;
  if (typeof error === 'object') {
    const rec = error as { message?: unknown; code?: unknown };
    if (typeof rec.code === 'string') {
      if (rec.code === '42P01') {
        return 'La table de notifications est introuvable sur le serveur.';
      }
      if (rec.code === '42501') {
        return 'Accès refusé aux notifications pour ce compte.';
      }
      if (rec.code === '42703') {
        return 'Certaines colonnes de notifications ne correspondent pas au schéma serveur.';
      }
    }
    if (typeof rec.message === 'string' && rec.message.trim().length > 0) {
      return rec.message.trim();
    }
  }
  return fallback;
}

export function sortNotificationsNewestFirst(
  items: readonly AppNotification[],
): AppNotification[] {
  return [...items].sort((a, b) => {
    const timeA = Date.parse(a.createdAt);
    const timeB = Date.parse(b.createdAt);
    const safeA = Number.isFinite(timeA) ? timeA : 0;
    const safeB = Number.isFinite(timeB) ? timeB : 0;
    if (safeB !== safeA) return safeB - safeA;
    return b.id.localeCompare(a.id);
  });
}

export function dedupeNotifications(
  items: readonly AppNotification[],
): AppNotification[] {
  const byId = new Map<string, AppNotification>();
  for (const item of items) {
    const existing = byId.get(item.id);
    if (!existing) {
      byId.set(item.id, item);
      continue;
    }
    // Conserve l'état lu si l'une des copies a déjà `readAt`.
    const readAt = existing.readAt ?? item.readAt;
    byId.set(item.id, { ...existing, ...item, readAt });
  }
  return sortNotificationsNewestFirst(Array.from(byId.values()));
}

export function mergeRealtimeNotification(
  current: readonly AppNotification[],
  incoming: AppNotification,
  expectedUserId: string,
  eventType: 'INSERT' | 'UPDATE' | 'DELETE',
): AppNotification[] {
  // Isolation stricte par compte : rejette toute notification d'un autre utilisateur.
  if (incoming.userId.trim().toLowerCase() !== expectedUserId.trim().toLowerCase()) {
    return [...current];
  }
  if (eventType === 'DELETE') {
    return current.filter((n) => n.id !== incoming.id);
  }
  const index = current.findIndex((n) => n.id === incoming.id);
  if (index === -1) {
    return dedupeNotifications([incoming, ...current]);
  }
  const next = [...current];
  next[index] = incoming;
  return dedupeNotifications(next);
}

export function computeUnreadCount(items: readonly AppNotification[]): number {
  let count = 0;
  for (const item of items) {
    if (!item.readAt) count += 1;
  }
  return count;
}

export function formatRelativeNotificationDate(
  isoDate: string,
  nowMs: number = Date.now(),
): string {
  const parsed = Date.parse(isoDate);
  if (!Number.isFinite(parsed)) return '';
  const diffSeconds = Math.max(0, Math.floor((nowMs - parsed) / 1000));
  if (diffSeconds < 60) return 'À l’instant';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `Il y a ${diffMinutes} min`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `Il y a ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Hier';
  if (diffDays < 7) return `Il y a ${diffDays} j`;
  try {
    return new Intl.DateTimeFormat('fr-CD', {
      day: 'numeric',
      month: 'short',
    }).format(new Date(parsed));
  } catch {
    return new Date(parsed).toLocaleDateString();
  }
}

export async function fetchNotifications(
  client: SupabaseNotificationsClientLike | null,
  userId: string | null | undefined,
  options: { limit?: number } = {},
): Promise<NotificationServiceResult<AppNotification[]>> {
  if (!client || !isValidNotificationUuid(userId)) {
    return {
      status: 'unconfigured',
      data: [],
      error: null,
    };
  }
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 100);

  try {
    const { data, error } = await client
      .from(NOTIFICATIONS_TABLE)
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      return {
        status: 'error',
        data: [],
        error: formatSupabaseError(error, 'Impossible de charger les notifications.'),
      };
    }

    const mapped: AppNotification[] = [];
    if (Array.isArray(data)) {
      for (const row of data) {
        const item = mapSupabaseNotificationRow(row);
        if (item && item.userId.toLowerCase() === userId.toLowerCase()) {
          mapped.push(item);
        }
      }
    }

    return {
      status: 'ok',
      data: dedupeNotifications(mapped),
      error: null,
    };
  } catch (err) {
    return {
      status: 'error',
      data: [],
      error: formatSupabaseError(err, 'Erreur réseau lors du chargement des notifications.'),
    };
  }
}

export async function fetchUnreadNotificationsCount(
  client: SupabaseNotificationsClientLike | null,
  userId: string | null | undefined,
): Promise<NotificationServiceResult<number>> {
  if (!client || !isValidNotificationUuid(userId)) {
    return { status: 'unconfigured', data: 0, error: null };
  }

  try {
    const { count, error } = await client
      .from(NOTIFICATIONS_TABLE)
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .is('read_at', null);

    if (error) {
      return {
        status: 'error',
        data: 0,
        error: formatSupabaseError(error, 'Impossible de compter les notifications non lues.'),
      };
    }

    return {
      status: 'ok',
      data: typeof count === 'number' && Number.isFinite(count) && count >= 0 ? count : 0,
      error: null,
    };
  } catch (err) {
    return {
      status: 'error',
      data: 0,
      error: formatSupabaseError(err, 'Erreur réseau lors du comptage des notifications.'),
    };
  }
}

/**
 * Marque une notification comme lue.
 * Sécurité : n'envoie STRICTEMENT que `{ read_at }` filtré par `id` et `user_id`.
 * Ne modifie jamais le contenu, le titre, le message ou la catégorie.
 */
export async function markNotificationAsRead(
  client: SupabaseNotificationsClientLike | null,
  userId: string | null | undefined,
  notificationId: string,
  readAtIso: string = new Date().toISOString(),
): Promise<NotificationServiceResult<{ id: string; readAt: string } | null>> {
  if (!client || !isValidNotificationUuid(userId)) {
    return { status: 'unconfigured', data: null, error: null };
  }
  const cleanId = notificationId.trim();
  if (!cleanId) {
    return { status: 'error', data: null, error: 'Identifiant de notification invalide.' };
  }

  try {
    const { error } = await client
      .from(NOTIFICATIONS_TABLE)
      .update({ read_at: readAtIso })
      .eq('id', cleanId)
      .eq('user_id', userId)
      .is('read_at', null);

    if (error) {
      return {
        status: 'error',
        data: null,
        error: formatSupabaseError(error, 'Impossible de marquer la notification comme lue.'),
      };
    }

    return {
      status: 'ok',
      data: { id: cleanId, readAt: readAtIso },
      error: null,
    };
  } catch (err) {
    return {
      status: 'error',
      data: null,
      error: formatSupabaseError(err, 'Erreur réseau lors de la mise à jour de lecture.'),
    };
  }
}

/**
 * Marque toutes les notifications non lues du compte connecté comme lues.
 * Sécurité : n'envoie STRICTEMENT que `{ read_at }` filtré par `user_id` et `read_at IS NULL`.
 */
export async function markAllNotificationsAsRead(
  client: SupabaseNotificationsClientLike | null,
  userId: string | null | undefined,
  readAtIso: string = new Date().toISOString(),
): Promise<NotificationServiceResult<{ readAt: string } | null>> {
  if (!client || !isValidNotificationUuid(userId)) {
    return { status: 'unconfigured', data: null, error: null };
  }

  try {
    const { error } = await client
      .from(NOTIFICATIONS_TABLE)
      .update({ read_at: readAtIso })
      .eq('user_id', userId)
      .is('read_at', null);

    if (error) {
      return {
        status: 'error',
        data: null,
        error: formatSupabaseError(
          error,
          'Impossible de marquer toutes les notifications comme lues.',
        ),
      };
    }

    return {
      status: 'ok',
      data: { readAt: readAtIso },
      error: null,
    };
  } catch (err) {
    return {
      status: 'error',
      data: null,
      error: formatSupabaseError(err, 'Erreur réseau lors de la mise à jour globale.'),
    };
  }
}

function parseNotificationPreferencesRow(
  row: unknown,
  expectedUserId: string,
): NotificationPreferencesRemoteRow | null {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const rec = row as Record<string, unknown>;
  const rowUserId = typeof rec.user_id === 'string' ? rec.user_id.trim() : expectedUserId;
  if (rowUserId.toLowerCase() !== expectedUserId.toLowerCase()) {
    return null;
  }

  const values: Record<string, boolean> = {};
  const availableKeys: string[] = [];

  for (const [key, val] of Object.entries(rec)) {
    if (IGNORED_PREFERENCE_COLUMNS.has(key)) continue;
    if (typeof val === 'boolean') {
      values[key] = val;
      availableKeys.push(key);
    }
  }

  // Conserve d'abord l'ordre connu (social, payments, live), puis les éventuelles autres colonnes booléennes réelles.
  const orderedKeys = [
    ...KNOWN_NOTIFICATION_PREFERENCE_KEYS.filter((k) => availableKeys.includes(k)),
    ...availableKeys.filter(
      (k) => !(KNOWN_NOTIFICATION_PREFERENCE_KEYS as readonly string[]).includes(k),
    ),
  ];

  return {
    userId: rowUserId,
    values,
    availableKeys: orderedKeys,
    updatedAt: typeof rec.updated_at === 'string' ? rec.updated_at : null,
  };
}

export async function fetchNotificationPreferences(
  client: SupabaseNotificationsClientLike | null,
  userId: string | null | undefined,
): Promise<NotificationPreferencesLoadResult> {
  if (!client || !isValidNotificationUuid(userId)) {
    return {
      status: 'unconfigured',
      data: null,
      hasRemoteRow: false,
      error: null,
    };
  }

  try {
    const { data, error } = await client
      .from(NOTIFICATION_PREFERENCES_TABLE)
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      return {
        status: 'error',
        data: null,
        hasRemoteRow: false,
        error: formatSupabaseError(
          error,
          'Impossible de charger vos préférences de notifications.',
        ),
      };
    }

    if (!data) {
      return {
        status: 'ok',
        data: null,
        hasRemoteRow: false,
        error: null,
      };
    }

    const parsed = parseNotificationPreferencesRow(data, userId);
    return {
      status: 'ok',
      data: parsed,
      hasRemoteRow: Boolean(parsed),
      error: null,
    };
  } catch (err) {
    return {
      status: 'error',
      data: null,
      hasRemoteRow: false,
      error: formatSupabaseError(
        err,
        'Erreur réseau lors du chargement des préférences de notifications.',
      ),
    };
  }
}

/**
 * Met à jour uniquement les préférences explicitement modifiées pour l'utilisateur connecté.
 * N'invente ni nouvelle catégorie ni colonne inconnue.
 */
export async function updateNotificationPreferences(
  client: SupabaseNotificationsClientLike | null,
  userId: string | null | undefined,
  patch: Readonly<Record<string, boolean>>,
  options: { allowedKeys?: readonly string[]; hasExistingRow?: boolean } = {},
): Promise<NotificationServiceResult<NotificationPreferencesRemoteRow | null>> {
  if (!client || !isValidNotificationUuid(userId)) {
    return { status: 'unconfigured', data: null, error: null };
  }

  const allowedSet = new Set<string>(
    options.allowedKeys && options.allowedKeys.length > 0
      ? options.allowedKeys
      : KNOWN_NOTIFICATION_PREFERENCE_KEYS,
  );

  const sanitizedPatch: Record<string, boolean> = {};
  for (const [key, val] of Object.entries(patch)) {
    if (IGNORED_PREFERENCE_COLUMNS.has(key)) continue;
    if (!allowedSet.has(key)) continue;
    if (typeof val === 'boolean') {
      sanitizedPatch[key] = val;
    }
  }

  if (Object.keys(sanitizedPatch).length === 0) {
    return {
      status: 'error',
      data: null,
      error: 'Aucune préférence valide à enregistrer.',
    };
  }

  try {
    const query =
      options.hasExistingRow === false
        ? client
            .from(NOTIFICATION_PREFERENCES_TABLE)
            .upsert({ user_id: userId, ...sanitizedPatch }, { onConflict: 'user_id' })
            .select('*')
            .maybeSingle()
        : client
            .from(NOTIFICATION_PREFERENCES_TABLE)
            .update(sanitizedPatch)
            .eq('user_id', userId)
            .select('*')
            .maybeSingle();

    const { data, error } = await query;

    if (error) {
      return {
        status: 'error',
        data: null,
        error: formatSupabaseError(
          error,
          'Impossible d’enregistrer vos préférences de notifications.',
        ),
      };
    }

    if (!data) {
      return {
        status: 'error',
        data: null,
        error: 'Le serveur n’a pas confirmé la mise à jour des préférences.',
      };
    }

    const parsed = parseNotificationPreferencesRow(data, userId);
    return {
      status: 'ok',
      data: parsed,
      error: null,
    };
  } catch (err) {
    return {
      status: 'error',
      data: null,
      error: formatSupabaseError(
        err,
        'Erreur réseau lors de l’enregistrement des préférences.',
      ),
    };
  }
}
