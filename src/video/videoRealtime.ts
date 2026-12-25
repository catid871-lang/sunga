import { getSupabaseClient, isSupabaseConfigured } from '../services/supabaseClient';
import {
  ProviderMediaCommentRecord,
  ProviderMediaEngagementStats,
} from './videoTypes';
import {
  isCommentPubliclyVisible,
  normalizeCommentStatus,
  resolveModerationStatusFromRow,
} from './videoValidation';

export type RealtimeChannelStatus =
  | 'SUBSCRIBED'
  | 'TIMED_OUT'
  | 'CLOSED'
  | 'CHANNEL_ERROR';

const activeChannels = new Map<string, number>();

/**
 * Fusion idempotente d'un événement commentaire temps réel (évite les doublons lors d'une reconnexion).
 */
export function mergeRealtimeComment(
  list: readonly ProviderMediaCommentRecord[],
  eventType: 'INSERT' | 'UPDATE' | 'DELETE',
  row: Record<string, unknown>,
  currentUserId?: string | null,
): ProviderMediaCommentRecord[] {
  const id = String(row.id ?? '');
  if (!id) return [...list];

  if (eventType === 'DELETE') {
    return list.filter((c) => c.id !== id);
  }

  const status = normalizeCommentStatus(row.status);
  const ownerId = String(row.user_id ?? '');
  const visible =
    isCommentPubliclyVisible(status) ||
    Boolean(currentUserId && ownerId === currentUserId);

  if (!visible) {
    return list.filter((c) => c.id !== id);
  }

  const existingIdx = list.findIndex((c) => c.id === id);
  if (eventType === 'UPDATE' && existingIdx >= 0) {
    return list.map((c) =>
      c.id === id
        ? {
            ...c,
            body: String(row.body ?? c.body),
            status,
            updatedAt: String(row.updated_at ?? c.updatedAt),
          }
        : c,
    );
  }

  if (existingIdx >= 0) {
    return [...list];
  }

  return [
    {
      id,
      mediaId: String(row.media_id ?? ''),
      userId: ownerId,
      authorName: ownerId === currentUserId ? 'Vous' : 'Membre SUNGA',
      authorAvatarUrl: null,
      body: String(row.body ?? ''),
      status,
      createdAt: String(row.created_at ?? new Date().toISOString()),
      updatedAt: String(row.updated_at ?? new Date().toISOString()),
    },
    ...list,
  ];
}

/**
 * Souscription unique (dédupliquée) aux commentaires d'une vidéo.
 */
export function subscribeToMediaComments(params: {
  mediaId: string;
  onEvent: (eventType: 'INSERT' | 'UPDATE' | 'DELETE', row: Record<string, unknown>) => void;
  onStatus?: (status: RealtimeChannelStatus) => void;
}): () => void {
  if (!isSupabaseConfigured()) return () => {};
  const client = getSupabaseClient();
  if (!client) return () => {};

  const channelKey = `sunga-video-comments:${params.mediaId}`;
  const refCount = activeChannels.get(channelKey) ?? 0;
  activeChannels.set(channelKey, refCount + 1);

  const uniqueName = `${channelKey}:${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const channel = client
    .channel(uniqueName)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'provider_media_comments',
        filter: `media_id=eq.${params.mediaId}`,
      },
      (payload) => {
        const evt = payload.eventType as 'INSERT' | 'UPDATE' | 'DELETE';
        const row = (
          evt === 'DELETE' ? payload.old : payload.new
        ) as Record<string, unknown>;
        if (row && typeof row === 'object') {
          params.onEvent(evt, row);
        }
      },
    )
    .subscribe((status) => {
      params.onStatus?.(status as RealtimeChannelStatus);
    });

  return () => {
    const curr = (activeChannels.get(channelKey) ?? 1) - 1;
    if (curr <= 0) {
      activeChannels.delete(channelKey);
    } else {
      activeChannels.set(channelKey, curr);
    }
    void client.removeChannel(channel);
  };
}

/**
 * Souscription aux compteurs autoritaires (`provider_media_engagement_stats`).
 */
export function subscribeToEngagementStats(params: {
  mediaIds: readonly string[];
  onStatsUpdate: (stats: ProviderMediaEngagementStats) => void;
  onStatus?: (status: RealtimeChannelStatus) => void;
}): () => void {
  if (!isSupabaseConfigured() || params.mediaIds.length === 0) return () => {};
  const client = getSupabaseClient();
  if (!client) return () => {};

  const watchedSet = new Set(params.mediaIds);
  const channelName = `sunga-video-stats:${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const channel = client
    .channel(channelName)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'provider_media_engagement_stats',
      },
      (payload) => {
        const row = payload.new as Record<string, unknown> | null;
        if (!row) return;
        const mediaId = String(row.media_id ?? '');
        if (!watchedSet.has(mediaId)) return;
        params.onStatsUpdate({
          mediaId,
          likesCount: Math.max(0, Number(row.likes_count ?? 0) || 0),
          commentsCount: Math.max(0, Number(row.comments_count ?? 0) || 0),
          viewsCount: Math.max(0, Number(row.views_count ?? 0) || 0),
          updatedAt: row.updated_at ? String(row.updated_at) : null,
        });
      },
    )
    .subscribe((status) => {
      params.onStatus?.(status as RealtimeChannelStatus);
    });

  return () => {
    void client.removeChannel(channel);
  };
}

/**
 * Souscription temps réel aux statuts de modération des réalisations du prestataire.
 */
export function subscribeToProviderMediaModeration(params: {
  providerId: string;
  onUpdate: (mediaId: string, isApproved: boolean, moderationStatus: ReturnType<typeof resolveModerationStatusFromRow>) => void;
  onStatus?: (status: RealtimeChannelStatus) => void;
}): () => void {
  if (!isSupabaseConfigured()) return () => {};
  const client = getSupabaseClient();
  if (!client) return () => {};

  const channelName = `sunga-provider-media-status:${params.providerId}:${Date.now()}`;
  const channel = client
    .channel(channelName)
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'provider_media',
        filter: `provider_id=eq.${params.providerId}`,
      },
      (payload) => {
        const row = payload.new as Record<string, unknown> | null;
        if (!row) return;
        const mediaId = String(row.id ?? '');
        if (!mediaId) return;
        const modStatus = resolveModerationStatusFromRow(row);
        params.onUpdate(
          mediaId,
          modStatus === 'approved',
          modStatus,
        );
      },
    )
    .subscribe((status) => {
      params.onStatus?.(status as RealtimeChannelStatus);
    });

  return () => {
    void client.removeChannel(channel);
  };
}
