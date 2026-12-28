export type LiveSessionStatus =
  | 'draft'
  | 'scheduled'
  | 'waiting'
  | 'live'
  | 'ended'
  | 'cancelled';

export type LiveVisibility = 'public' | 'followers' | 'private';

export interface ProviderLiveSession {
  id: string;
  providerId: string;
  providerName?: string;
  providerAvatarUrl?: string | null;
  providerIsVerified?: boolean;
  title: string;
  description: string;
  visibility: LiveVisibility;
  status: LiveSessionStatus;
  scheduledFor: string | null;
  startedAt: string | null;
  endedAt: string | null;
  streamingProvider: string | null;
  externalRoomId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateLiveSessionInput {
  title: string;
  description?: string;
  visibility: LiveVisibility;
  status: 'draft' | 'scheduled';
  scheduledFor?: string | null;
}

export interface UpdateLiveSessionInput {
  title?: string;
  description?: string;
  visibility?: LiveVisibility;
  status?: LiveSessionStatus;
  scheduledFor?: string | null;
}

export interface LiveServiceResult<T> {
  success: boolean;
  data?: T;
  error?: string;
  errorCode?:
    | 'NOT_CONFIGURED'
    | 'UNAUTHENTICATED'
    | 'FORBIDDEN_ROLE'
    | 'NOT_OWNER'
    | 'VALIDATION_ERROR'
    | 'TABLE_MISSING'
    | 'STREAMING_PROVIDER_UNAVAILABLE'
    | 'NETWORK_ERROR';
  tableMissing?: boolean;
}

/**
 * Contrat d'isolation pour un futur fournisseur vidéo temps réel (LiveKit, Mux, Agora, Cloudflare Stream).
 * Aucun flux vidéo ni jeton factice n'est généré côté frontend tant qu'un fournisseur réel n'est pas configuré.
 */
export interface LiveStreamingProviderAdapter {
  readonly providerName: string;
  readonly isConfigured: boolean;
  requestBroadcastSession?: (params: {
    sessionId: string;
    providerId: string;
    title: string;
  }) => Promise<
    LiveServiceResult<{
      roomId: string;
      publishEndpoint: string;
    }>
  >;
  requestPlaybackSession?: (params: {
    sessionId: string;
    viewerUserId: string | null;
  }) => Promise<
    LiveServiceResult<{
      playbackUrl: string;
    }>
  >;
  stopBroadcastSession?: (params: {
    sessionId: string;
    roomId: string;
  }) => Promise<LiveServiceResult<void>>;
}

export const UNCONFIGURED_STREAMING_ADAPTER: LiveStreamingProviderAdapter = {
  providerName: 'unconfigured',
  isConfigured: false,
};
