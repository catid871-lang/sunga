import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  classifySystemError,
  ErrorClassificationContext,
  isVersionOlderThan,
} from './classifySystemError';
import { SungaSystemStateScreen } from './SungaSystemStateScreen';
import {
  ActiveSystemState,
  ClassifiedSystemErrorResult,
  SystemStateContextPayload,
  SystemStateId,
} from './systemStateTypes';

export const SUNGA_APP_VERSION = '1.0.0';

function getEnvString(key: string): string {
  try {
    const meta = import.meta as unknown as { env?: Record<string, string | undefined> };
    return (meta?.env?.[key] ?? '').trim();
  } catch {
    return '';
  }
}

export function getConfiguredSupportChannel(): string | undefined {
  const url = getEnvString('VITE_SUPPORT_URL');
  if (url) return url;
  const email = getEnvString('VITE_SUPPORT_EMAIL');
  if (email) return `mailto:${email}`;
  return undefined;
}

export function isMaintenanceModeEnabled(): boolean {
  const raw = getEnvString('VITE_MAINTENANCE_MODE').toLowerCase();
  return raw === 'true' || raw === '1' || raw === 'yes';
}

export function getMinimumRequiredAppVersion(): string | null {
  const raw = getEnvString('VITE_MIN_APP_VERSION');
  return raw || null;
}

export interface SystemStateContextValue {
  activeState: ActiveSystemState | null;
  isOnline: boolean;
  showState: (id: SystemStateId, payload?: SystemStateContextPayload) => void;
  clearState: (expectedId?: SystemStateId) => void;
  /**
   * Classe une erreur réelle et affiche l'écran contextuel approprié.
   * Retourne le résultat de classification afin que l'appelant puisse traiter
   * séparément les erreurs SQL/schéma (`schema_error_passthrough`) sans jamais les masquer.
   */
  reportError: (
    error: unknown,
    context?: ErrorClassificationContext,
    payload?: SystemStateContextPayload,
  ) => ClassifiedSystemErrorResult;
  /** Enregistre la dernière opération interrompue hors ligne pour la relancer automatiquement au retour du réseau. */
  setPendingRetryOperation: (op: (() => void | Promise<void>) | null) => void;
}

const SystemStateContext = createContext<SystemStateContextValue | null>(null);

export const SystemStateProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const [activeState, setActiveState] = useState<ActiveSystemState | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
      ? navigator.onLine
      : true,
  );
  const pendingRetryRef = useRef<(() => void | Promise<void>) | null>(null);

  const showState = useCallback(
    (id: SystemStateId, payload?: SystemStateContextPayload) => {
      setActiveState({
        id,
        payload,
        openedAt: Date.now(),
      });
    },
    [],
  );

  const clearState = useCallback((expectedId?: SystemStateId) => {
    setActiveState((prev) => {
      if (!prev) return null;
      if (expectedId && prev.id !== expectedId) return prev;
      return null;
    });
  }, []);

  const setPendingRetryOperation = useCallback(
    (op: (() => void | Promise<void>) | null) => {
      pendingRetryRef.current = op;
    },
    [],
  );

  const reportError = useCallback(
    (
      error: unknown,
      context: ErrorClassificationContext = {},
      payload: SystemStateContextPayload = {},
    ): ClassifiedSystemErrorResult => {
      const classified = classifySystemError(error, {
        ...context,
        isOnline: context.isOnline ?? isOnline,
      });

      if (classified.kind === 'system_state') {
        showState(classified.stateId, {
          ...payload,
          retryAfterSeconds:
            payload.retryAfterSeconds ?? classified.retryAfterSeconds,
        });
      }

      return classified;
    },
    [isOnline, showState],
  );

  // Vérification de maintenance & version minimale au démarrage
  useEffect(() => {
    if (isMaintenanceModeEnabled()) {
      showState('maintenance', {
        nonDismissable: true,
        onPrimary: () => {
          if (typeof window !== 'undefined') {
            window.location.reload();
          }
        },
      });
      return;
    }

    const minVersion = getMinimumRequiredAppVersion();
    if (minVersion && isVersionOlderThan(SUNGA_APP_VERSION, minVersion)) {
      showState('update_required', {
        nonDismissable: true,
        updateUrl: getEnvString('VITE_APP_UPDATE_URL') || undefined,
      });
    }
  }, [showState]);

  // Détection réelle hors ligne / retour en ligne + reprise de l'opération initiale
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleOffline = () => {
      setIsOnline(false);
      setActiveState((prev) => {
        if (prev?.id === 'maintenance' || prev?.id === 'update_required') {
          return prev;
        }
        return {
          id: 'offline',
          openedAt: Date.now(),
          payload: {
            onPrimary: async () => {
              const onlineNow =
                typeof navigator !== 'undefined' &&
                typeof navigator.onLine === 'boolean'
                  ? navigator.onLine
                  : true;
              if (!onlineNow) return;
              setIsOnline(true);
              clearState('offline');
              const op = pendingRetryRef.current;
              pendingRetryRef.current = null;
              if (op) {
                await op();
              }
            },
          },
        };
      });
    };

    const handleOnline = () => {
      setIsOnline(true);
      setActiveState((prev) => (prev?.id === 'offline' ? null : prev));
      const op = pendingRetryRef.current;
      if (op) {
        pendingRetryRef.current = null;
        void Promise.resolve(op()).catch(() => {});
      }
    };

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      handleOffline();
    }

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [clearState]);

  const value = useMemo<SystemStateContextValue>(
    () => ({
      activeState,
      isOnline,
      showState,
      clearState,
      reportError,
      setPendingRetryOperation,
    }),
    [activeState, isOnline, showState, clearState, reportError, setPendingRetryOperation],
  );

  return (
    <SystemStateContext.Provider value={value}>
      {/* Préserve l'arbre applicatif et les saisies de formulaire en arrière-plan */}
      {children}
      {activeState ? (
        <SungaSystemStateScreen
          stateId={activeState.id}
          payload={activeState.payload}
          onDismiss={() => clearState(activeState.id)}
        />
      ) : null}
    </SystemStateContext.Provider>
  );
};

export function useSystemState(): SystemStateContextValue {
  const ctx = useContext(SystemStateContext);
  if (!ctx) {
    return {
      activeState: null,
      isOnline: true,
      showState: () => {},
      clearState: () => {},
      reportError: (error, context) => classifySystemError(error, context),
      setPendingRetryOperation: () => {},
    };
  }
  return ctx;
}
