import {
  AuthChangeEvent,
  createClient,
  EmailOtpType,
  Session,
  SupabaseClient,
  User,
} from '@supabase/supabase-js';
import {
  classifySupabaseAuthError,
  parseAuthCallbackParams,
  SupabaseCallbackErrorReason,
} from '../utils/authValidation';

export const OFFICIAL_SUPABASE_URL = 'https://esmgbldyqkyqusyvdpdt.supabase.co';
export const OFFICIAL_SUPABASE_PROJECT_ID = 'esmgbldyqkyqusyvdpdt';
export const OFFICIAL_SUPABASE_REGION = 'eu-west-1';
export const AUTH_CALLBACK_PATH = '/auth/callback';
export const SUPABASE_AUTH_FLOW_TYPE: 'pkce' | 'implicit' = 'pkce';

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

export function getAuthCallbackRedirectUrl(customOrigin?: string): string {
  if (customOrigin && customOrigin.trim().length > 0) {
    return `${customOrigin.replace(/\/+$/, '')}${AUTH_CALLBACK_PATH}`;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    const origin = window.location.origin.replace(/\/+$/, '');
    return `${origin}${AUTH_CALLBACK_PATH}`;
  }
  return `https://sunga-red.vercel.app${AUTH_CALLBACK_PATH}`;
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

export function getSupabaseStorageKey(): string {
  try {
    const hostPrefix = new URL(getSupabaseUrl()).hostname.split('.')[0];
    if (hostPrefix) {
      return `sb-${hostPrefix}-auth-token`;
    }
  } catch {
    // fallback sur l'identifiant officiel
  }
  return `sb-${OFFICIAL_SUPABASE_PROJECT_ID}-auth-token`;
}

/**
 * Vérifie si le navigateur détient le code_verifier PKCE correspondant au flux.
 */
export function hasBrowserPkceCodeVerifier(flowId?: string | null): boolean {
  if (typeof window === 'undefined' || !window.localStorage) {
    return false;
  }
  const storageKey = getSupabaseStorageKey();
  const hasKey = (key: string): boolean => {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return false;
      const parsed: unknown = JSON.parse(raw);
      return typeof parsed === 'string' && parsed.trim().length > 0;
    } catch {
      return false;
    }
  };
  if (flowId && /^[a-zA-Z0-9_-]{8,64}$/.test(flowId)) {
    return hasKey(`${storageKey}-flow-${flowId}-code-verifier`);
  }
  return hasKey(`${storageKey}-code-verifier`);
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
        // En mode PKCE, notre route /auth/callback effectue un échange unique contrôlé
        // afin d'éviter le double exchangeCodeForSession provoqué par _initialize().
        detectSessionInUrl: SUPABASE_AUTH_FLOW_TYPE === 'implicit',
        flowType: SUPABASE_AUTH_FLOW_TYPE,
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

export async function syncSupabaseRealtimeAuth(
  session: Session | null,
): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client || typeof client.realtime?.setAuth !== 'function') {
    return false;
  }
  const token =
    session &&
    typeof session.access_token === 'string' &&
    session.access_token.trim().length > 0 &&
    session.user?.is_anonymous !== true
      ? session.access_token
      : null;
  try {
    await client.realtime.setAuth(token);
    return token !== null;
  } catch {
    return false;
  }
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
    void syncSupabaseRealtimeAuth(session);
    callback(event, session);
  });
  return () => {
    subscription.unsubscribe();
  };
}

export interface SungaAuthUserMetadata {
  account_type?: 'client' | 'provider';
  preferred_language?: string;
  last_name?: string;
  middle_name?: string;
  first_name?: string;
  display_name?: string;
  city?: string;
  commune?: string;
  neighborhood?: string;
  quartier?: string;
}

export interface EmailPasswordSignUpResult {
  success: boolean;
  user: User | null;
  session: Session | null;
  requiresEmailConfirmation: boolean;
  requiresConfiguration?: boolean;
  errorMessage?: string;
}

export interface EmailPasswordSignInResult {
  success: boolean;
  session: Session | null;
  user: User | null;
  emailNotConfirmed?: boolean;
  requiresConfiguration?: boolean;
  errorMessage?: string;
}

export interface ResendConfirmationResult {
  success: boolean;
  requiresConfiguration?: boolean;
  errorMessage?: string;
}

export interface AuthCallbackConfirmResult {
  success: boolean;
  status: 'confirmed' | 'expired' | 'invalid' | 'unconfigured' | 'error';
  errorCode?: SupabaseCallbackErrorReason;
  session: Session | null;
  user: User | null;
  requiresConfiguration?: boolean;
  errorMessage?: string;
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

/**
 * Interface minimale injectable pour tester les flux Supabase Auth sans contourner l'architecture.
 */
export interface SupabaseAuthAdapter {
  signUp: (params: {
    email: string;
    password: string;
    options?: {
      emailRedirectTo?: string;
      data?: SungaAuthUserMetadata;
    };
  }) => Promise<{ data: { user: User | null; session: Session | null }; error: { message: string } | null }>;
  signInWithPassword: (params: {
    email: string;
    password: string;
  }) => Promise<{ data: { user: User | null; session: Session | null }; error: { message: string } | null }>;
  resend: (params: {
    type: 'signup';
    email: string;
    options?: { emailRedirectTo?: string };
  }) => Promise<{ error: { message: string } | null }>;
  exchangeCodeForSession: (
    authCode: string,
  ) => Promise<{ data: { user: User | null; session: Session | null }; error: { message: string } | null }>;
  verifyOtp: (params: {
    token_hash: string;
    type: EmailOtpType;
  }) => Promise<{ data: { user: User | null; session: Session | null }; error: { message: string } | null }>;
  getSession: () => Promise<{ data: { session: Session | null }; error: { message: string } | null }>;
  getUser: () => Promise<{ data: { user: User | null }; error: { message: string } | null }>;
}

function toAuthAdapter(client: SupabaseClient): SupabaseAuthAdapter {
  return {
    signUp: (params) => client.auth.signUp(params),
    signInWithPassword: (params) => client.auth.signInWithPassword(params),
    resend: (params) => client.auth.resend(params),
    exchangeCodeForSession: (code) => client.auth.exchangeCodeForSession(code),
    verifyOtp: (params) => client.auth.verifyOtp(params),
    getSession: () => client.auth.getSession(),
    getUser: () => client.auth.getUser(),
  };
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
 * Inscription native Supabase Auth avec e-mail, mot de passe et lien de confirmation.
 * Ne contourne jamais la vérification d'e-mail et ne stocke jamais le mot de passe manuellement.
 */
export async function signUpWithEmailPassword(
  params: {
    email: string;
    password: string;
    metadata?: SungaAuthUserMetadata;
    emailRedirectTo?: string;
  },
  adapterOverride?: SupabaseAuthAdapter,
): Promise<EmailPasswordSignUpResult> {
  let auth = adapterOverride;
  if (!auth) {
    if (!isSupabaseConfigured()) {
      return {
        success: false,
        user: null,
        session: null,
        requiresEmailConfirmation: true,
        requiresConfiguration: true,
        errorMessage:
          "Configuration Supabase requise : renseignez VITE_SUPABASE_ANON_KEY pour créer votre compte et envoyer le lien de confirmation par e-mail.",
      };
    }
    const client = getSupabaseClient();
    if (!client) {
      return {
        success: false,
        user: null,
        session: null,
        requiresEmailConfirmation: true,
        requiresConfiguration: true,
        errorMessage: 'Client Supabase indisponible.',
      };
    }
    auth = toAuthAdapter(client);
  }

  try {
    const redirectTo = params.emailRedirectTo ?? getAuthCallbackRedirectUrl();
    const { data, error } = await auth.signUp({
      email: params.email.trim().toLowerCase(),
      password: params.password,
      options: {
        emailRedirectTo: redirectTo,
        data: params.metadata,
      },
    });

    if (error) {
      return {
        success: false,
        user: null,
        session: null,
        requiresEmailConfirmation: true,
        errorMessage: mapSupabaseAuthError(error.message),
      };
    }

    // Supabase renvoie parfois identities = [] lorsqu'un compte existe déjà avec confirmation activée
    if (
      data.user &&
      Array.isArray(data.user.identities) &&
      data.user.identities.length === 0
    ) {
      return {
        success: false,
        user: null,
        session: null,
        requiresEmailConfirmation: true,
        errorMessage:
          'Cette adresse e-mail est déjà associée à un compte SUNGA. Connectez-vous pour retrouver votre accès.',
      };
    }

    const isEmailConfirmed = Boolean(data.user?.email_confirmed_at);
    const hasConfirmedSession = Boolean(data.session && data.user && isEmailConfirmed);

    return {
      success: true,
      user: data.user,
      session: hasConfirmedSession ? data.session : null,
      requiresEmailConfirmation: !hasConfirmedSession,
    };
  } catch {
    return {
      success: false,
      user: null,
      session: null,
      requiresEmailConfirmation: true,
      errorMessage:
        'Problème de connexion réseau. Vérifiez votre accès internet et réessayez.',
    };
  }
}

/**
 * Renvoie le lien de confirmation natif Supabase Auth vers l'adresse e-mail.
 */
export async function resendSignupConfirmationEmail(
  params: {
    email: string;
    emailRedirectTo?: string;
  },
  adapterOverride?: SupabaseAuthAdapter,
): Promise<ResendConfirmationResult> {
  let auth = adapterOverride;
  if (!auth) {
    if (!isSupabaseConfigured()) {
      return {
        success: false,
        requiresConfiguration: true,
        errorMessage:
          "Configuration Supabase requise : renseignez VITE_SUPABASE_ANON_KEY pour renvoyer l'e-mail de confirmation.",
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
    auth = toAuthAdapter(client);
  }

  try {
    const redirectTo = params.emailRedirectTo ?? getAuthCallbackRedirectUrl();
    const { error } = await auth.resend({
      type: 'signup',
      email: params.email.trim().toLowerCase(),
      options: {
        emailRedirectTo: redirectTo,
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
        "Problème de connexion réseau lors du renvoi de l'e-mail. Réessayez.",
    };
  }
}

/**
 * Connexion native Supabase Auth par e-mail et mot de passe (`signInWithPassword`).
 * Refuse les comptes dont l'adresse e-mail n'est pas encore confirmée.
 */
export async function signInWithEmailPassword(
  params: {
    email: string;
    password: string;
  },
  adapterOverride?: SupabaseAuthAdapter,
): Promise<EmailPasswordSignInResult> {
  let auth = adapterOverride;
  if (!auth) {
    if (!isSupabaseConfigured()) {
      return {
        success: false,
        session: null,
        user: null,
        requiresConfiguration: true,
        errorMessage:
          'Configuration Supabase requise : renseignez VITE_SUPABASE_ANON_KEY pour vous connecter à SUNGA.',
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
    auth = toAuthAdapter(client);
  }

  try {
    const { data, error } = await auth.signInWithPassword({
      email: params.email.trim().toLowerCase(),
      password: params.password,
    });

    if (error) {
      const lower = error.message.toLowerCase();
      const emailNotConfirmed =
        lower.includes('email not confirmed') || lower.includes('email_not_confirmed');
      return {
        success: false,
        session: null,
        user: null,
        emailNotConfirmed,
        errorMessage: mapSupabaseAuthError(error.message),
      };
    }

    if (!data.session || !data.user) {
      return {
        success: false,
        session: null,
        user: null,
        errorMessage: 'Session introuvable après connexion. Veuillez réessayer.',
      };
    }

    // Garde supplémentaire : exiger une adresse e-mail confirmée côté Supabase Auth
    if (!data.user.email_confirmed_at) {
      return {
        success: false,
        session: null,
        user: null,
        emailNotConfirmed: true,
        errorMessage:
          "Votre adresse e-mail n'est pas encore confirmée. Ouvrez votre boîte e-mail et cliquez sur le lien de confirmation avant de continuer.",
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
        'Problème de connexion réseau lors de la connexion. Vérifiez votre accès internet et réessayez.',
    };
  }
}

const CALLBACK_DEDUP_PROD_SCOPE = {};
let callbackScopeCache = new WeakMap<
  object,
  Map<string, Promise<AuthCallbackConfirmResult>>
>();

export function resetAuthCallbackDeduplicationForTests(): void {
  callbackScopeCache = new WeakMap();
}

function formatCallbackReasonMessage(reason: SupabaseCallbackErrorReason): {
  status: 'expired' | 'invalid';
  message: string;
} {
  switch (reason) {
    case 'otp_expired':
      return {
        status: 'expired',
        message:
          'Ce lien de confirmation a expiré ou a déjà été utilisé. Demandez l’envoi d’un nouveau lien de confirmation ci-dessous.',
      };
    case 'flow_state_expired':
      return {
        status: 'expired',
        message:
          'Votre session de confirmation a expiré (flow_state_expired). Demandez un nouveau lien et ouvrez-le dans ce même navigateur.',
      };
    case 'flow_state_not_found':
      return {
        status: 'invalid',
        message:
          'État de confirmation introuvable (flow_state_not_found). Ce lien a peut-être déjà été consommé ou ouvert depuis un autre navigateur. Demandez un nouveau lien ci-dessous.',
      };
    case 'missing_code_verifier':
      return {
        status: 'invalid',
        message:
          'Clé de vérification PKCE absente dans ce navigateur. Ouvrez le lien dans le navigateur utilisé lors de l’inscription ou demandez un nouveau lien ci-dessous.',
      };
    case 'access_denied':
      return {
        status: 'invalid',
        message:
          'Accès refusé lors de la confirmation de l’e-mail (access_denied). Demandez l’envoi d’un nouveau lien de confirmation ci-dessous.',
      };
    default:
      return {
        status: 'invalid',
        message:
          'Ce lien de confirmation est invalide ou incomplet. Demandez un nouveau lien de confirmation ci-dessous.',
      };
  }
}

async function executeSinglePkceCallback(params: {
  code: string;
  flowId: string | null;
  auth: SupabaseAuthAdapter;
  hasCodeVerifier: boolean;
}): Promise<AuthCallbackConfirmResult> {
  const { code, auth, hasCodeVerifier } = params;

  if (!hasCodeVerifier) {
    // Si l'utilisateur actualise une page dont le code vient déjà d'être validé
    // dans ce même navigateur, vérifier d'abord la session confirmée existante.
    const existing = await auth.getSession();
    if (existing.data.session?.access_token && existing.data.session.user?.email_confirmed_at) {
      const userCheck = await auth.getUser();
      const verifiedUser = !userCheck.error && userCheck.data.user
        ? userCheck.data.user
        : existing.data.session.user;
      if (verifiedUser.email_confirmed_at) {
        return {
          success: true,
          status: 'confirmed',
          session: existing.data.session,
          user: verifiedUser,
        };
      }
    }

    const mapped = formatCallbackReasonMessage('missing_code_verifier');
    return {
      success: false,
      status: mapped.status,
      errorCode: 'missing_code_verifier',
      session: null,
      user: null,
      errorMessage: mapped.message,
    };
  }

  const { data, error } = await auth.exchangeCodeForSession(code);
  if (error) {
    const reason = classifySupabaseAuthError({ rawMessage: error.message });
    const mapped = formatCallbackReasonMessage(reason);
    return {
      success: false,
      status: mapped.status,
      errorCode: reason,
      session: null,
      user: null,
      errorMessage: mapped.message,
    };
  }

  if (!data.session?.access_token || !data.user || !data.user.email_confirmed_at) {
    return {
      success: false,
      status: 'invalid',
      errorCode: 'invalid',
      session: null,
      user: null,
      errorMessage:
        "Impossible d'établir une session confirmée avec ce lien. Demandez un nouvel e-mail ci-dessous.",
    };
  }

  return {
    success: true,
    status: 'confirmed',
    session: data.session,
    user: data.user,
  };
}

async function executeImplicitCallback(params: {
  auth: SupabaseAuthAdapter;
}): Promise<AuthCallbackConfirmResult> {
  const { auth } = params;
  const { data: sessionData, error: sessionErr } = await auth.getSession();
  if (sessionErr || !sessionData.session?.access_token || !sessionData.session.user) {
    return {
      success: false,
      status: 'invalid',
      errorCode: 'invalid',
      session: null,
      user: null,
      errorMessage:
        sessionErr
          ? mapSupabaseAuthError(sessionErr.message)
          : 'Aucune session valide détectée dans le lien de confirmation. Demandez un nouvel e-mail ci-dessous.',
    };
  }

  const { data: userData, error: userErr } = await auth.getUser();
  const verifiedUser = !userErr && userData.user ? userData.user : sessionData.session.user;
  if (!verifiedUser?.email_confirmed_at) {
    return {
      success: false,
      status: 'invalid',
      errorCode: 'invalid',
      session: null,
      user: null,
      errorMessage:
        "Votre adresse e-mail n'apparaît pas encore confirmée sur la session. Demandez un nouveau lien.",
    };
  }

  return {
    success: true,
    status: 'confirmed',
    session: sessionData.session,
    user: verifiedUser,
  };
}

/**
 * Fonction UNIQUE de traitement de la route `/auth/callback`.
 * - Respecte strictement le `flowType` configuré (`pkce` ou `implicit`) sans jamais exécuter les deux mécanismes ensemble.
 * - En mode PKCE : vérifie la présence du `code_verifier` dans le navigateur et déduplique l'appel à `exchangeCodeForSession(code)` pour qu'il ne s'exécute qu'une seule fois.
 * - En mode Implicit : vérifie uniquement la session établie par Supabase JS (`detectSessionInUrl: true`) sans appeler `exchangeCodeForSession()`.
 * - Ne considère jamais la confirmation réussie sans session valide et `email_confirmed_at` confirmé.
 */
export async function confirmEmailFromCallback(
  params: {
    search?: string;
    hash?: string;
    flowType?: 'pkce' | 'implicit';
    hasCodeVerifier?: (flowId: string | null) => boolean;
  } = {},
  adapterOverride?: SupabaseAuthAdapter,
): Promise<AuthCallbackConfirmResult> {
  const search =
    params.search ?? (typeof window !== 'undefined' ? window.location.search : '');
  const hash =
    params.hash ?? (typeof window !== 'undefined' ? window.location.hash : '');
  const parsed = parseAuthCallbackParams(search, hash);

  if (parsed.error || parsed.errorCode || parsed.errorDescription) {
    const reason = classifySupabaseAuthError({
      error: parsed.error,
      errorCode: parsed.errorCode,
      errorDescription: parsed.errorDescription,
    });
    const mapped = formatCallbackReasonMessage(reason);
    return {
      success: false,
      status: mapped.status,
      errorCode: reason,
      session: null,
      user: null,
      errorMessage: mapped.message,
    };
  }

  let auth = adapterOverride;
  if (!auth) {
    if (!isSupabaseConfigured()) {
      return {
        success: false,
        status: 'unconfigured',
        session: null,
        user: null,
        requiresConfiguration: true,
        errorMessage:
          'Configuration Supabase requise (VITE_SUPABASE_ANON_KEY) pour valider le lien de confirmation.',
      };
    }
    const client = getSupabaseClient();
    if (!client) {
      return {
        success: false,
        status: 'unconfigured',
        session: null,
        user: null,
        requiresConfiguration: true,
        errorMessage: 'Client Supabase indisponible.',
      };
    }
    auth = toAuthAdapter(client);
  }

  const activeFlowType = params.flowType ?? SUPABASE_AUTH_FLOW_TYPE;

  try {
    if (activeFlowType === 'pkce') {
      if (parsed.code) {
        const scopeKey: object = adapterOverride ?? CALLBACK_DEDUP_PROD_SCOPE;
        let codeMap = callbackScopeCache.get(scopeKey);
        if (!codeMap) {
          codeMap = new Map();
          callbackScopeCache.set(scopeKey, codeMap);
        }

        const dedupKey = `${parsed.flowId ?? 'default'}:${parsed.code}`;
        const existingPromise = codeMap.get(dedupKey);
        if (existingPromise) {
          return existingPromise;
        }

        const hasCodeVerifier = params.hasCodeVerifier
          ? params.hasCodeVerifier(parsed.flowId)
          : adapterOverride
            ? true
            : hasBrowserPkceCodeVerifier(parsed.flowId);

        const promise = executeSinglePkceCallback({
          code: parsed.code,
          flowId: parsed.flowId,
          auth,
          hasCodeVerifier,
        });
        codeMap.set(dedupKey, promise);
        return promise;
      }

      if (parsed.accessToken) {
        return {
          success: false,
          status: 'invalid',
          errorCode: 'invalid',
          session: null,
          user: null,
          errorMessage:
            'Ce lien utilise un flux incompatible avec la configuration PKCE actuelle. Demandez un nouveau lien de confirmation.',
        };
      }

      return {
        success: false,
        status: 'invalid',
        errorCode: 'invalid',
        session: null,
        user: null,
        errorMessage:
          "Aucun code d'autorisation PKCE valide trouvé dans ce lien. Ouvrez le lien complet reçu par e-mail ou demandez un nouvel envoi.",
      };
    }

    // Mode Implicit strict : ne jamais appeler exchangeCodeForSession()
    if (parsed.code && !parsed.accessToken) {
      return {
        success: false,
        status: 'invalid',
        errorCode: 'invalid',
        session: null,
        user: null,
        errorMessage:
          'Paramètre PKCE reçu alors que le client est configuré en mode Implicit. Demandez un nouveau lien de confirmation.',
      };
    }

    if (!parsed.accessToken && !parsed.refreshToken) {
      return {
        success: false,
        status: 'invalid',
        errorCode: 'invalid',
        session: null,
        user: null,
        errorMessage:
          'Aucun jeton de confirmation valide trouvé dans le fragment URL. Ouvrez le lien complet reçu par e-mail ou demandez un nouvel envoi.',
      };
    }

    return await executeImplicitCallback({ auth });
  } catch {
    return {
      success: false,
      status: 'error',
      session: null,
      user: null,
      errorMessage:
        'Problème de connexion réseau lors de la confirmation du lien. Réessayez dans un instant.',
    };
  }
}

export async function signOutSupabase(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const { error } = await client.auth.signOut();
  if (error) {
    throw new Error(error.message);
  }
}

export function mapSupabaseAuthError(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (lower.includes('email not confirmed') || lower.includes('email_not_confirmed')) {
    return "Votre adresse e-mail n'est pas encore confirmée. Ouvrez votre boîte e-mail et cliquez sur le lien de confirmation reçu pour activer votre compte.";
  }
  if (lower.includes('flow_state_expired') || lower.includes('flow state has expired')) {
    return 'Votre session de confirmation a expiré (flow_state_expired). Demandez un nouveau lien de confirmation.';
  }
  if (
    lower.includes('flow_state_not_found') ||
    lower.includes('invalid flow state') ||
    lower.includes('no valid flow state')
  ) {
    return 'État de confirmation introuvable (flow_state_not_found). Demandez un nouveau lien de confirmation depuis votre navigateur.';
  }
  if (lower.includes('code verifier') || lower.includes('code_verifier')) {
    return 'Clé PKCE absente dans ce navigateur. Ouvrez le lien dans le navigateur utilisé lors de l’inscription ou demandez un nouveau lien.';
  }
  if (lower.includes('access_denied')) {
    return 'Accès refusé lors de la confirmation (access_denied). Demandez un nouveau lien de confirmation.';
  }
  if (
    lower.includes('invalid login credentials') ||
    lower.includes('invalid_credentials')
  ) {
    return 'Adresse e-mail ou mot de passe incorrect. Vérifiez vos identifiants et réessayez.';
  }
  if (
    lower.includes('already registered') ||
    lower.includes('already exists') ||
    lower.includes('email_exists')
  ) {
    return 'Cette adresse e-mail est déjà associée à un compte SUNGA. Connectez-vous pour retrouver votre accès.';
  }
  if (lower.includes('weak password') || lower.includes('password should be')) {
    return 'Le mot de passe est trop court ou trop fragile (8 caractères minimum requis).';
  }
  if (lower.includes('invalid email') || lower.includes('unable to validate email')) {
    return 'Adresse e-mail invalide. Vérifiez le format saisi (ex. nom@domaine.com).';
  }
  if (lower.includes('rate limit') || lower.includes('security purposes') || lower.includes('too many')) {
    return 'Trop de demandes rapprochées. Patientez quelques instants avant de demander un nouvel e-mail.';
  }
  if (lower.includes('expired') || lower.includes('otp_expired')) {
    return 'Ce lien de confirmation a expiré. Cliquez sur « Renvoyer l’e-mail » pour recevoir un nouveau lien.';
  }
  if (lower.includes('invalid') || lower.includes('token')) {
    return 'Lien de confirmation invalide ou déjà utilisé. Demandez un nouvel e-mail de confirmation.';
  }
  if (lower.includes('signup') || lower.includes('user not found') || lower.includes('signups not allowed')) {
    return "Aucun compte trouvé pour cette adresse e-mail. Créez d'abord un compte SUNGA.";
  }
  if (lower.includes('network') || lower.includes('fetch') || lower.includes('timeout')) {
    return 'Problème de connexion au serveur. Vérifiez votre connexion internet et réessayez.';
  }
  if (lower.includes('session') || lower.includes('jwt')) {
    return 'Votre session a expiré. Reconnectez-vous avec votre adresse e-mail et votre mot de passe.';
  }
  return 'Une erreur est survenue lors de l’authentification. Veuillez réessayer.';
}
