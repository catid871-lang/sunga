import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { getSupabaseClient } from '../services/supabaseClient';
import {
  subscribeToUserNotifications,
  NotificationRealtimeSubscription,
} from './notificationRealtime';
import {
  computeUnreadCount,
  fetchNotificationPreferences,
  fetchNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  mergeRealtimeNotification,
  updateNotificationPreferences,
} from './notificationService';
import {
  AppNotification,
  isValidNotificationUuid,
  NotificationPreferencesRemoteRow,
  NotificationRealtimeStatus,
  NotificationRole,
} from './notificationTypes';
import { getActiveSungaLanguage } from '../i18n/i18nClient';
import { normalizeUserFacingError } from '../i18n/errorNormalizer';
import { getNotificationCenterCopy } from '../i18n/locales/pulseNotif25';

export type NotificationsSyncState = 'idle' | 'unconfigured' | 'loading' | 'ready' | 'error';

export interface NotificationsContextValue {
  readonly userId: string | null;
  readonly role: NotificationRole | null;
  readonly notifications: readonly AppNotification[];
  readonly unreadCount: number;
  readonly syncState: NotificationsSyncState;
  readonly isLoading: boolean;
  readonly error: string | null;
  readonly actionError: string | null;
  readonly realtimeStatus: NotificationRealtimeStatus;
  readonly preferences: NotificationPreferencesRemoteRow | null;
  readonly preferencesState: NotificationsSyncState;
  readonly preferencesHasRemoteRow: boolean;
  readonly preferencesError: string | null;
  readonly refresh: () => Promise<void>;
  readonly refreshPreferences: () => Promise<void>;
  readonly markAsRead: (notificationId: string) => Promise<boolean>;
  readonly markAllAsRead: () => Promise<boolean>;
  readonly clearActionError: () => void;
  readonly updatePreference: (
    key: string,
    value: boolean,
  ) => Promise<{ ok: boolean; error: string | null }>;
}

const EMPTY_CONTEXT_VALUE: NotificationsContextValue = {
  userId: null,
  role: null,
  notifications: [],
  unreadCount: 0,
  syncState: 'unconfigured',
  isLoading: false,
  error: null,
  actionError: null,
  realtimeStatus: 'disabled',
  preferences: null,
  preferencesState: 'unconfigured',
  preferencesHasRemoteRow: false,
  preferencesError: null,
  refresh: async () => {},
  refreshPreferences: async () => {},
  markAsRead: async () => false,
  markAllAsRead: async () => false,
  clearActionError: () => {},
  updatePreference: async () => ({
    ok: false,
    error: normalizeUserFacingError({ code: 'session_not_found' }, { language: getActiveSungaLanguage() }).message,
  }),
};

const NotificationsContext = createContext<NotificationsContextValue>(EMPTY_CONTEXT_VALUE);

export interface NotificationsProviderProps {
  readonly userId: string | null | undefined;
  readonly role: NotificationRole | null;
  readonly children: React.ReactNode;
}

export const NotificationsProvider: React.FC<NotificationsProviderProps> = ({
  userId,
  role,
  children,
}) => {
  const validUserId = isValidNotificationUuid(userId) ? userId.trim() : null;
  const activeUserIdRef = useRef<string | null>(validUserId);
  const subscriptionRef = useRef<NotificationRealtimeSubscription | null>(null);

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [syncState, setSyncState] = useState<NotificationsSyncState>(
    validUserId ? 'loading' : 'unconfigured',
  );
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] =
    useState<NotificationRealtimeStatus>('disabled');

  const [preferences, setPreferences] = useState<NotificationPreferencesRemoteRow | null>(null);
  const [preferencesState, setPreferencesState] = useState<NotificationsSyncState>(
    validUserId ? 'loading' : 'unconfigured',
  );
  const [preferencesHasRemoteRow, setPreferencesHasRemoteRow] = useState(false);
  const [preferencesError, setPreferencesError] = useState<string | null>(null);

  const unreadCount = useMemo(
    () => computeUnreadCount(notifications),
    [notifications],
  );

  const loadList = useCallback(async (targetUserId: string | null) => {
    const client = getSupabaseClient();
    if (!client || !targetUserId) {
      setNotifications([]);
      setError(null);
      setSyncState('unconfigured');
      return;
    }

    setSyncState('loading');
    setError(null);
    const result = await fetchNotifications(client, targetUserId, { limit: 50 });
    if (activeUserIdRef.current !== targetUserId) return;

    if (result.status === 'unconfigured') {
      setNotifications([]);
      setError(null);
      setSyncState('unconfigured');
      return;
    }
    if (result.status === 'error') {
      const lang = getActiveSungaLanguage();
      setNotifications([]);
      setError(
        result.error
          ? normalizeUserFacingError(result.error, { language: lang }).message
          : getNotificationCenterCopy(lang).errorLoadBody,
      );
      setSyncState('error');
      return;
    }
    setNotifications(result.data);
    setError(null);
    setSyncState('ready');
  }, []);

  const loadPrefs = useCallback(async (targetUserId: string | null) => {
    const client = getSupabaseClient();
    if (!client || !targetUserId) {
      setPreferences(null);
      setPreferencesHasRemoteRow(false);
      setPreferencesError(null);
      setPreferencesState('unconfigured');
      return;
    }

    setPreferencesState('loading');
    setPreferencesError(null);
    const result = await fetchNotificationPreferences(client, targetUserId);
    if (activeUserIdRef.current !== targetUserId) return;

    if (result.status === 'unconfigured') {
      setPreferences(null);
      setPreferencesHasRemoteRow(false);
      setPreferencesError(null);
      setPreferencesState('unconfigured');
      return;
    }
    if (result.status === 'error') {
      setPreferences(null);
      setPreferencesHasRemoteRow(false);
      setPreferencesError(
        result.error ?? 'Impossible de charger vos préférences de notifications.',
      );
      setPreferencesState('error');
      return;
    }
    setPreferences(result.data);
    setPreferencesHasRemoteRow(result.hasRemoteRow);
    setPreferencesError(null);
    setPreferencesState('ready');
  }, []);

  useEffect(() => {
    activeUserIdRef.current = validUserId;

    // Nettoyage immédiat lors d'une déconnexion ou d'un changement de compte.
    if (subscriptionRef.current) {
      void subscriptionRef.current.unsubscribe();
      subscriptionRef.current = null;
    }
    setNotifications([]);
    setError(null);
    setActionError(null);
    setPreferences(null);
    setPreferencesHasRemoteRow(false);
    setPreferencesError(null);

    const client = getSupabaseClient();
    if (!client || !validUserId) {
      setSyncState('unconfigured');
      setPreferencesState('unconfigured');
      setRealtimeStatus('disabled');
      return;
    }

    void loadList(validUserId);
    void loadPrefs(validUserId);

    const sub = subscribeToUserNotifications({
      client,
      userId: validUserId,
      onEvent: (event) => {
        if (activeUserIdRef.current !== validUserId) return;
        setNotifications((prev) =>
          mergeRealtimeNotification(prev, event.notification, validUserId, event.eventType),
        );
        setSyncState((prev) => (prev === 'loading' ? 'ready' : prev));
      },
      onStatusChange: (status) => {
        if (activeUserIdRef.current !== validUserId) return;
        setRealtimeStatus(status);
      },
    });
    subscriptionRef.current = sub;

    return () => {
      if (subscriptionRef.current === sub) {
        subscriptionRef.current = null;
      }
      void sub.unsubscribe();
    };
  }, [validUserId, loadList, loadPrefs]);

  const refresh = useCallback(async () => {
    await loadList(validUserId);
  }, [loadList, validUserId]);

  const refreshPreferences = useCallback(async () => {
    await loadPrefs(validUserId);
  }, [loadPrefs, validUserId]);

  const markAsRead = useCallback(
    async (notificationId: string): Promise<boolean> => {
      const client = getSupabaseClient();
      if (!client || !validUserId) return false;
      const existing = notifications.find((n) => n.id === notificationId);
      if (existing?.readAt) return true;

      setActionError(null);
      const result = await markNotificationAsRead(client, validUserId, notificationId);
      if (activeUserIdRef.current !== validUserId) return false;

      if (result.status !== 'ok' || !result.data) {
        setActionError(result.error ?? 'Impossible de marquer la notification comme lue.');
        return false;
      }

      const confirmedReadAt = result.data.readAt;
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId && !n.readAt ? { ...n, readAt: confirmedReadAt } : n)),
      );
      return true;
    },
    [validUserId, notifications],
  );

  const markAllAsRead = useCallback(async (): Promise<boolean> => {
    const client = getSupabaseClient();
    if (!client || !validUserId) return false;
    if (unreadCount === 0) return true;

    setActionError(null);
    const result = await markAllNotificationsAsRead(client, validUserId);
    if (activeUserIdRef.current !== validUserId) return false;

    if (result.status !== 'ok' || !result.data) {
      setActionError(result.error ?? 'Impossible de tout marquer comme lu.');
      return false;
    }

    const confirmedReadAt = result.data.readAt;
    setNotifications((prev) =>
      prev.map((n) => (n.readAt ? n : { ...n, readAt: confirmedReadAt })),
    );
    return true;
  }, [validUserId, unreadCount]);

  const updatePreference = useCallback(
    async (key: string, value: boolean): Promise<{ ok: boolean; error: string | null }> => {
      const client = getSupabaseClient();
      if (!client || !validUserId) {
        return {
          ok: false,
          error: normalizeUserFacingError({ code: 'server_error' }, { language: getActiveSungaLanguage() }).message,
        };
      }

      setPreferencesError(null);
      const result = await updateNotificationPreferences(
        client,
        validUserId,
        { [key]: value },
        {
          allowedKeys: preferences?.availableKeys,
          hasExistingRow: preferencesHasRemoteRow,
        },
      );

      if (activeUserIdRef.current !== validUserId) {
        return {
          ok: false,
          error: normalizeUserFacingError({ code: 'session_expired' }, { language: getActiveSungaLanguage() }).message,
        };
      }

      if (result.status !== 'ok' || !result.data) {
        const lang = getActiveSungaLanguage();
        const message = result.error
          ? normalizeUserFacingError(result.error, { language: lang }).message
          : getNotificationCenterCopy(lang).errorLoadBody;
        setPreferencesError(message);
        return { ok: false, error: message };
      }

      setPreferences(result.data);
      setPreferencesHasRemoteRow(true);
      setPreferencesState('ready');
      setPreferencesError(null);
      return { ok: true, error: null };
    },
    [validUserId, preferences, preferencesHasRemoteRow],
  );

  const clearActionError = useCallback(() => setActionError(null), []);

  const value = useMemo<NotificationsContextValue>(
    () => ({
      userId: validUserId,
      role,
      notifications,
      unreadCount,
      syncState,
      isLoading: syncState === 'loading',
      error,
      actionError,
      realtimeStatus,
      preferences,
      preferencesState,
      preferencesHasRemoteRow,
      preferencesError,
      refresh,
      refreshPreferences,
      markAsRead,
      markAllAsRead,
      clearActionError,
      updatePreference,
    }),
    [
      validUserId,
      role,
      notifications,
      unreadCount,
      syncState,
      error,
      actionError,
      realtimeStatus,
      preferences,
      preferencesState,
      preferencesHasRemoteRow,
      preferencesError,
      refresh,
      refreshPreferences,
      markAsRead,
      markAllAsRead,
      clearActionError,
      updatePreference,
    ],
  );

  return (
    <NotificationsContext.Provider value={value}>
      {children}
    </NotificationsContext.Provider>
  );
};

export function useNotifications(): NotificationsContextValue {
  return useContext(NotificationsContext);
}
