import {
  AuthChangeEvent,
  createClient,
  Session,
  SupabaseClient,
  User,
} from '@supabase/supabase-js';

export const OFFICIAL_SUPABASE_URL = 'https://esmgbldyqkyqusyvdpdt.supabase.co';
export const OFFICIAL_SUPABASE_PROJECT_ID = 'esmgbldyqkyqusyvdpdt';
export const OFFICIAL_SUPABASE_REGION = 'eu-west-1';

function readEnvVar(name: string): string {
  // Vite runtime
  try {
    const metaEnv = (
      import.meta as unknown as { env?: Record<string, string | undefined> }
    ).env;
    if (metaEnv && typeof metaEnv[name] === 'string') {
      return metaEnv[name] ?? '';
    }
  } catch {
    // ignore in Node test runner
  }
  // Node / Expo fallback (only public VITE_/EXPO_PUBLIC_ keys, never service_role)
  if (
    typeof process !== 'undefined' &&
    process.env &&
    typeof process.env[name] === 'string'
  ) {
    return process.env[name] ?? '';
  }
  return '';
}

export function getSupabaseUrl(): string {
  return (
    readEnvVar('VITE_SUPABASE_URL') ||
    readEnvVar('EXPO_PUBLIC_SUPABASE_URL') ||
    OFFICIAL_SUPABASE_URL
  );
}

export function getSupabaseAnonKey(): string {
  return (
    readEnvVar('VITE_SUPABASE_ANON_KEY') ||
    readEnvVar('EXPO_PUBLIC_SUPABASE_ANON_KEY') ||
    ''
  );
}

/**
 * Indique si une véritable clé publique Supabase (anon key) est configurée.
 * Refuse les valeurs d'exemple (ex. À_CONFIGURER_AVEC_LA_CLÉ_PUBLIQUE).
 * La clé service_role n'est jamais utilisée côté client.
 */
export function isSupabaseConfigured(): boolean {
  const url = getSupabaseUrl().trim();
  const anonKey = getSupabaseAnonKey().trim();
  if (!url.startsWith('https://') || anonKey.length <= 20) {
    return false;
  }
  if (
    anonKey.includes('À_CONFIGURER') ||
    anonKey.includes('A_CONFIGURER') ||
    anonKey.includes('YOUR_')
  ) {
    return false;
  }
  return true;
}

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}

export async function getActiveSupabaseSession(): Promise<Session | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client.auth.getSession();
  if (error) {
    throw new Error(error.message);
  }
  return data.session;
}

export function subscribeToSupabaseAuthChanges(
  callback: (event: AuthChangeEvent, session: Session | null) => void,
): () => void {
  const client = getSupabaseClient();
  if (!client) {
    return () => {};
  }
  const {
    data: { subscription },
  } = client.auth.onAuthStateChange((event, session) => {
    callback(event, session);
  });
  return () => {
    subscription.unsubscribe();
  };
}

export interface EmailOtpRequestResult {
  success: boolean;
  requiresConfiguration?: boolean;
  errorMessage?: string;
}

export interface EmailOtpVerifyResult {
  success: boolean;
  session: Session | null;
  user: User | null;
  requiresConfiguration?: boolean;
  errorMessage?: string;
}

export interface SungaAuthUserMetadata {
  account_type?: 'client' | 'provider';
  preferred_language?: string;
  last_name?: string;
  middle_name?: string;
  first_name?: string;
  display_name?: string;
  commune?: string;
  quartier?: string;
}

export function getSungaAvatarPublicUrl(avatarPath?: string | null): string | null {
  if (!avatarPath) return null;
  const trimmed = avatarPath.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
    return trimmed;
  }
  const client = getSupabaseClient();
  if (client) {
    const { data } = client.storage.from('sunga-avatars').getPublicUrl(trimmed);
    return data.publicUrl;
  }
  return `${getSupabaseUrl().replace(/\/+$/, '')}/storage/v1/object/public/sunga-avatars/${trimmed.replace(/^\/+/, '')}`;
}

/**
 * Demande un code OTP natif à 6 chiffres envoyé par email via Supabase Auth.
 * Aucun système OTP personnalisé ni clé service_role n'est utilisé.
 */
export async function requestEmailOtp(params: {
  email: string;
  shouldCreateUser: boolean;
  metadata?: SungaAuthUserMetadata;
}): Promise<EmailOtpRequestResult> {
  if (!isSupabaseConfigured()) {
    return {
      success: false,
      requiresConfiguration: true,
      errorMessage:
        'Configuration Supabase requise : renseignez VITE_SUPABASE_ANON_KEY pour envoyer un véritable code OTP à 6 chiffres par email.',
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

  try {
    const { error } = await client.auth.signInWithOtp({
      email: params.email.trim().toLowerCase(),
      options: {
        shouldCreateUser: params.shouldCreateUser,
        data: params.metadata,
      },
    });

    if (error) {
      return {
        success: false,
        errorMessage: mapSupabaseAuthError(error.message),
      };
    }

    return { success: true };
  } catch {
    return {
      success: false,
      errorMessage:
        'Problème de connexion réseau. Vérifiez votre accès internet et réessayez.',
    };
  }
}

/**
 * Vérifie le code OTP à 6 chiffres reçu par email via `supabase.auth.verifyOtp` (`type: 'email'`).
 * Conserve la session Supabase et `auth.uid()`.
 */
export async function verifyEmailOtp(params: {
  email: string;
  token: string;
}): Promise<EmailOtpVerifyResult> {
  if (!isSupabaseConfigured()) {
    return {
      success: false,
      session: null,
      user: null,
      requiresConfiguration: true,
      errorMessage:
        'Configuration Supabase requise : renseignez VITE_SUPABASE_ANON_KEY pour vérifier le code OTP auprès de Supabase Auth.',
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return {
      success: false,
      session: null,
      user: null,
      requiresConfiguration: true,
      errorMessage: 'Client Supabase indisponible.',
    };
  }

  try {
    const cleanToken = params.token.replace(/\D/g, '').slice(0, 6);
    const { data, error } = await client.auth.verifyOtp({
      email: params.email.trim().toLowerCase(),
      token: cleanToken,
      type: 'email',
    });

    if (error || !data.session || !data.user) {
      return {
        success: false,
        session: null,
        user: null,
        errorMessage: error
          ? mapSupabaseAuthError(error.message)
          : 'Session expirée ou introuvable après vérification du code. Demandez un nouveau code.',
      };
    }

    return {
      success: true,
      session: data.session,
      user: data.user,
    };
  } catch {
    return {
      success: false,
      session: null,
      user: null,
      errorMessage:
        'Problème de connexion réseau lors de la vérification du code. Réessayez.',
    };
  }
}

export async function signOutSupabase(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut();
}

export function mapSupabaseAuthError(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (
    lower.includes('already registered') ||
    lower.includes('already exists') ||
    lower.includes('email_exists')
  ) {
    return 'Cette adresse email est déjà associée à un compte SUNGA. Connectez-vous pour retrouver votre accès.';
  }
  if (lower.includes('invalid email') || lower.includes('unable to validate email')) {
    return 'Adresse email invalide. Vérifiez le format saisi (ex. nom@domaine.com).';
  }
  if (lower.includes('rate limit') || lower.includes('security purposes') || lower.includes('too many')) {
    return 'Trop de demandes rapprochées. Patientez quelques instants avant de demander un nouveau code.';
  }
  if (lower.includes('expired')) {
    return 'Ce code OTP a expiré. Cliquez sur « Renvoyer le code » pour en recevoir un nouveau.';
  }
  if (lower.includes('invalid') || lower.includes('token') || lower.includes('otp')) {
    return 'Code OTP incorrect. Vérifiez les 6 chiffres reçus par email et réessayez.';
  }
  if (lower.includes('signup') || lower.includes('user not found') || lower.includes('signups not allowed')) {
    return "Aucun compte trouvé pour cette adresse email. Créez d'abord un compte SUNGA.";
  }
  if (lower.includes('network') || lower.includes('fetch') || lower.includes('timeout')) {
    return 'Problème de connexion au serveur. Vérifiez votre connexion internet et réessayez.';
  }
  if (lower.includes('session') || lower.includes('jwt')) {
    return 'Votre session a expiré. Demandez un nouveau code de vérification par email.';
  }
  return 'Une erreur est survenue lors de l’authentification. Veuillez réessayer.';
}
