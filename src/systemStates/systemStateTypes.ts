export type SystemStateId =
  | 'offline'
  | 'not_found'
  | 'server_error'
  | 'timeout'
  | 'maintenance'
  | 'session_expired'
  | 'access_denied'
  | 'payment_failed'
  | 'upload_interrupted'
  | 'permission_required'
  | 'update_required'
  | 'rate_limited'
  | 'storage_full'
  | 'unexpected_error'
  | 'location_unavailable'
  | 'camera_unavailable'
  | 'mic_unavailable'
  | 'file_too_large'
  | 'unsupported_format'
  | 'invalid_credentials'
  | 'email_unverified'
  | 'code_expired'
  | 'account_suspended'
  | 'content_unavailable';

export type SystemStateCategory =
  | 'network'
  | 'navigation'
  | 'auth'
  | 'security'
  | 'system'
  | 'payment'
  | 'files'
  | 'permissions';

export type SystemStateWaveVariant = 1 | 2 | 3;

export type SystemStateIntegrationLevel =
  | 'functional'
  | 'partial'
  | 'backend_blocked';

export type SystemStateRecoveryStrategy =
  | 'retry_operation'
  | 'navigate_home'
  | 'refresh_check'
  | 'open_login'
  | 'go_back'
  | 'view_payment_status'
  | 'reupload_file'
  | 'acknowledge_settings'
  | 'open_update'
  | 'wait_cooldown'
  | 'reload_app'
  | 'pick_another_file'
  | 'resend_verification'
  | 'request_new_code'
  | 'contact_support';

export interface SystemStateDefinition {
  readonly id: SystemStateId;
  readonly number: string;
  readonly category: SystemStateCategory;
  readonly title: string;
  readonly message: string;
  readonly primaryLabel: string;
  readonly secondaryLabel?: string;
  readonly waveVariant: SystemStateWaveVariant;
  readonly recoveryStrategy: SystemStateRecoveryStrategy;
  readonly allowAutoRetry: boolean;
  readonly isBlocking: boolean;
  readonly integrationLevel: SystemStateIntegrationLevel;
  readonly triggerDescription: string;
  readonly dataSource: string;
  readonly locationHint: string;
}

export interface SystemStateContextPayload {
  /** Rôle courant pour adapter les libellés/redirections (Client / Prestataire / Visiteur). */
  role?: 'client' | 'provider' | 'visitor' | null;
  /** Détail contextuel court et non sensible (ex. nom de fichier, référence de commande). */
  detail?: string;
  /** Libellé lisible de la permission requise (ex. « Caméra », « Localisation »). */
  permissionLabel?: string;
  /** Délai d'attente réel renvoyé par le serveur (en secondes) pour rate_limited. */
  retryAfterSeconds?: number;
  /** Référence réelle de paiement/commande (jamais relancé automatiquement). */
  paymentRef?: string;
  /** Nom du fichier concerné (upload / format / taille). */
  fileName?: string;
  /** URL de mise à jour (si configurée). */
  updateUrl?: string;
  /** Canal de support réel (e-mail ou URL s'il est configuré). */
  supportChannel?: string;
  /** Adresse e-mail concernée pour le renvoi de vérification / code. */
  targetEmail?: string;
  /** Masque l'option de fermeture libre si l'état est bloquant (ex. maintenance, compte suspendu). */
  nonDismissable?: boolean;
  /** Action principale réelle fournie par l'appelant. */
  onPrimary?: () => void | Promise<void>;
  /** Action secondaire réelle fournie par l'appelant. */
  onSecondary?: () => void | Promise<void>;
  /** Libellé personnalisé éventuel pour l'action secondaire. */
  secondaryLabel?: string;
}

export interface ActiveSystemState {
  readonly id: SystemStateId;
  readonly payload?: SystemStateContextPayload;
  readonly openedAt: number;
}

export type ClassifiedSystemErrorResult =
  | {
      kind: 'system_state';
      stateId: SystemStateId;
      retryAfterSeconds?: number;
      rawCode?: string;
      detail?: string;
    }
  | {
      kind: 'schema_error_passthrough';
      rawCode: string;
      message: string;
    }
  | {
      kind: 'none';
    };
