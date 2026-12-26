export type AccountType = 'client' | 'provider';

export const OTP_CODE_LENGTH = 6;
export const OTP_EXPIRY_SECONDS = 300; // 5 minutes
export const OTP_RESEND_COOLDOWN_SECONDS = 0; // Pas de cooldown en développement
export const OTP_MAX_VERIFY_ATTEMPTS = 999999; // Illimité en développement

export interface EmailValidationResult {
  isValid: boolean;
  normalizedEmail: string;
  error?: string;
}

export interface OtpValidationResult {
  isValid: boolean;
  sanitizedCode: string;
  error?: string;
}

export interface RegisterFormInput {
  accountType: AccountType | null;
  lastName: string;
  middleName: string;
  firstName: string;
  email: string;
  commune: string;
  quartier: string;
}

export interface RegisterValidationErrors {
  accountType?: string;
  lastName?: string;
  middleName?: string;
  firstName?: string;
  email?: string;
  commune?: string;
  quartier?: string;
}

export interface RegisterValidationResult {
  isValid: boolean;
  errors: RegisterValidationErrors;
  normalizedEmail: string;
}

export interface OtpThrottleState {
  sentAtMs: number;
  expiresAtMs: number;
  resendAvailableAtMs: number;
  failedAttempts: number;
  resendCount: number;
}

/**
 * Extrait uniquement les chiffres d'un numéro saisi (utilitaire optionnel sur le profil).
 */
export function sanitizePhoneDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

/**
 * Formate l'affichage local optionnel du numéro (ex. "812 345 678").
 */
export function formatPhoneDisplay(raw: string, maxDigits = 9): string {
  const digits = sanitizePhoneDigits(raw).slice(0, maxDigits);
  const parts: string[] = [];
  for (let i = 0; i < digits.length; i += 3) {
    parts.push(digits.slice(i, i + 3));
  }
  return parts.join(' ');
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  const normalized = normalizeEmail(raw);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized);
}

export function maskEmailAddress(raw: string): string {
  const normalized = normalizeEmail(raw);
  const [local, domain] = normalized.split('@');
  if (!local || !domain) return normalized;
  if (local.length <= 2) return `${local.charAt(0)}***@${domain}`;
  return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
}

export function validateEmailInput(rawEmail: string): EmailValidationResult {
  const normalizedEmail = normalizeEmail(rawEmail);
  if (!normalizedEmail) {
    return {
      isValid: false,
      normalizedEmail,
      error: 'Veuillez saisir votre adresse email.',
    };
  }
  if (!isValidEmail(normalizedEmail)) {
    return {
      isValid: false,
      normalizedEmail,
      error: 'Adresse email invalide (ex. nom@domaine.com).',
    };
  }
  return {
    isValid: true,
    normalizedEmail,
  };
}

export const PASSWORD_MIN_LENGTH = 8;

export interface PasswordValidationResult {
  isValid: boolean;
  error?: string;
}

export function validatePasswordInput(rawPassword: string): PasswordValidationResult {
  if (!rawPassword || rawPassword.length === 0) {
    return {
      isValid: false,
      error: 'Veuillez saisir votre mot de passe.',
    };
  }
  if (rawPassword.length < PASSWORD_MIN_LENGTH) {
    return {
      isValid: false,
      error: `Le mot de passe doit contenir au moins ${PASSWORD_MIN_LENGTH} caractères.`,
    };
  }
  return { isValid: true };
}

export function validatePasswordConfirmation(
  password: string,
  confirmPassword: string,
): PasswordValidationResult {
  if (!confirmPassword) {
    return {
      isValid: false,
      error: 'Veuillez confirmer votre mot de passe.',
    };
  }
  if (password !== confirmPassword) {
    return {
      isValid: false,
      error: 'Les mots de passe ne correspondent pas.',
    };
  }
  return { isValid: true };
}

export interface ParsedAuthCallbackParams {
  code: string | null;
  flowId: string | null;
  tokenHash: string | null;
  type: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  error: string | null;
  errorCode: string | null;
  errorDescription: string | null;
  hasAnyAuthParams: boolean;
}

export function parseAuthCallbackParams(
  search: string,
  hash = '',
): ParsedAuthCallbackParams {
  const cleanSearch = search.startsWith('?') ? search.slice(1) : search;
  const cleanHash = hash.startsWith('#') ? hash.slice(1) : hash;
  const searchParams = new URLSearchParams(cleanSearch);
  const hashParams = new URLSearchParams(cleanHash);

  const readParam = (key: string): string | null => {
    const val = searchParams.get(key) ?? hashParams.get(key);
    return val && val.trim().length > 0 ? val.trim() : null;
  };

  const code = readParam('code');
  const flowId = readParam('sb_flow_id');
  const tokenHash = readParam('token_hash');
  const type = readParam('type');
  const accessToken = readParam('access_token');
  const refreshToken = readParam('refresh_token');
  const error = readParam('error');
  const errorCode = readParam('error_code');
  const errorDescription = readParam('error_description');

  const hasAnyAuthParams = Boolean(
    code || tokenHash || accessToken || refreshToken || error || errorCode || errorDescription,
  );

  return {
    code,
    flowId,
    tokenHash,
    type,
    accessToken,
    refreshToken,
    error,
    errorCode,
    errorDescription,
    hasAnyAuthParams,
  };
}

export type SupabaseCallbackErrorReason =
  | 'otp_expired'
  | 'flow_state_expired'
  | 'flow_state_not_found'
  | 'access_denied'
  | 'missing_code_verifier'
  | 'invalid';

export function classifySupabaseAuthError(params: {
  error?: string | null;
  errorCode?: string | null;
  errorDescription?: string | null;
  rawMessage?: string | null;
}): SupabaseCallbackErrorReason {
  const combined = `${params.errorCode ?? ''} ${params.error ?? ''} ${params.errorDescription ?? ''} ${params.rawMessage ?? ''}`
    .trim()
    .toLowerCase();

  if (combined.includes('flow_state_expired') || combined.includes('flow state has expired')) {
    return 'flow_state_expired';
  }
  if (
    combined.includes('flow_state_not_found') ||
    combined.includes('invalid flow state') ||
    combined.includes('no valid flow state')
  ) {
    return 'flow_state_not_found';
  }
  if (
    combined.includes('code verifier') ||
    combined.includes('code_verifier') ||
    combined.includes('missing_code_verifier')
  ) {
    return 'missing_code_verifier';
  }
  if (
    combined.includes('otp_expired') ||
    combined.includes('expired')
  ) {
    return 'otp_expired';
  }
  if (combined.includes('access_denied')) {
    return 'access_denied';
  }
  return 'invalid';
}

export function sanitizeOtpDigits(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, OTP_CODE_LENGTH);
}

export function isOtpCodeValid(rawCode: string): boolean {
  return /^\d{6}$/.test(sanitizeOtpDigits(rawCode));
}

export function validateOtpInput(rawCode: string): OtpValidationResult {
  const sanitizedCode = sanitizeOtpDigits(rawCode);
  if (sanitizedCode.length === 0) {
    return {
      isValid: false,
      sanitizedCode,
      error: 'Veuillez saisir le code à 6 chiffres reçu par email.',
    };
  }
  if (sanitizedCode.length !== OTP_CODE_LENGTH) {
    return {
      isValid: false,
      sanitizedCode,
      error: 'Le code de vérification doit contenir exactement 6 chiffres.',
    };
  }
  return {
    isValid: true,
    sanitizedCode,
  };
}

export function createInitialOtpThrottleState(
  nowMs: number = Date.now(),
  previousResendCount = 0,
): OtpThrottleState {
  return {
    sentAtMs: nowMs,
    expiresAtMs: nowMs + OTP_EXPIRY_SECONDS * 1000,
    resendAvailableAtMs: nowMs + OTP_RESEND_COOLDOWN_SECONDS * 1000,
    failedAttempts: 0,
    resendCount: previousResendCount,
  };
}

export function getOtpRemainingSeconds(
  state: OtpThrottleState,
  nowMs: number = Date.now(),
): number {
  return Math.max(0, Math.ceil((state.expiresAtMs - nowMs) / 1000));
}

export function getOtpResendCooldownSeconds(
  state: OtpThrottleState,
  nowMs: number = Date.now(),
): number {
  return Math.max(0, Math.ceil((state.resendAvailableAtMs - nowMs) / 1000));
}

export function isOtpExpired(
  state: OtpThrottleState,
  nowMs: number = Date.now(),
): boolean {
  return nowMs >= state.expiresAtMs;
}

export function isOtpLockedByAttempts(_state: OtpThrottleState): boolean {
  return false;
}

export function canVerifyOtpAttempt(
  state: OtpThrottleState,
  nowMs: number = Date.now(),
): { allowed: boolean; reason?: string } {
  if (isOtpExpired(state, nowMs)) {
    return {
      allowed: false,
      reason: 'Ce code a expiré. Cliquez sur « Renvoyer le code » pour en recevoir un nouveau.',
    };
  }
  return { allowed: true };
}

export function canRequestOtpResend(
  _state: OtpThrottleState,
  _nowMs: number = Date.now(),
): { allowed: boolean; remainingCooldownSeconds: number } {
  return {
    allowed: true,
    remainingCooldownSeconds: 0,
  };
}

export function recordOtpVerificationFailure(state: OtpThrottleState): OtpThrottleState {
  return {
    ...state,
    failedAttempts: state.failedAttempts + 1,
  };
}

export function formatOtpCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Vérifie que tous les champs obligatoires d'inscription par email sont renseignés.
 * Aucun numéro de téléphone ni mot de passe n'est exigé.
 */
export function isRegisterFormSubmittable(input: RegisterFormInput): boolean {
  return (
    input.accountType !== null &&
    input.lastName.trim().length > 0 &&
    input.firstName.trim().length > 0 &&
    normalizeEmail(input.email).length > 0 &&
    input.commune.trim().length > 0 &&
    input.quartier.trim().length > 0
  );
}

/**
 * Valide localement tous les champs d'inscription par email SUNGA (formulaire synthétique).
 */
export function validateRegisterFields(input: RegisterFormInput): RegisterValidationResult {
  const errors: RegisterValidationErrors = {};
  const emailCheck = validateEmailInput(input.email);

  if (!input.accountType) {
    errors.accountType = 'Veuillez choisir un type de compte (Client ou Prestataire).';
  }

  if (input.lastName.trim().length < 2) {
    errors.lastName = 'Veuillez saisir votre nom (2 caractères minimum).';
  }

  if (input.firstName.trim().length < 2) {
    errors.firstName = 'Veuillez saisir votre prénom (2 caractères minimum).';
  }

  if (!emailCheck.isValid) {
    errors.email = emailCheck.error;
  }

  if (input.commune.trim().length === 0) {
    errors.commune = 'Veuillez sélectionner votre commune à Kinshasa.';
  }

  if (input.quartier.trim().length < 2) {
    errors.quartier = 'Veuillez renseigner votre quartier.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    normalizedEmail: emailCheck.normalizedEmail,
  };
}

// ---------------------------------------------------------------------------
// Refonte Parcours de Création de Compte (Langues, Photo, Client & Prestataire)
// ---------------------------------------------------------------------------

export type RegistrationLanguageCode = 'fr' | 'ln' | 'en' | 'sw' | 'kg' | 'lua';

export interface RegistrationLanguageOption {
  code: RegistrationLanguageCode;
  nativeName: string;
  frenchName: string;
  subtitle: string;
}

export const REGISTRATION_LANGUAGES: readonly RegistrationLanguageOption[] = [
  {
    code: 'fr',
    nativeName: 'Français',
    frenchName: 'Français',
    subtitle: 'Langue par défaut · Kinshasa',
  },
  {
    code: 'ln',
    nativeName: 'Lingála',
    frenchName: 'Lingala',
    subtitle: 'Lingala · Kinshasa',
  },
  {
    code: 'en',
    nativeName: 'English',
    frenchName: 'Anglais',
    subtitle: 'English',
  },
  {
    code: 'sw',
    nativeName: 'Kiswahili',
    frenchName: 'Swahili',
    subtitle: 'Kiswahili (RDC)',
  },
  {
    code: 'kg',
    nativeName: 'Kikongo ya Leta',
    frenchName: 'Kikongo',
    subtitle: 'Kikongo',
  },
  {
    code: 'lua',
    nativeName: 'Tshiluba',
    frenchName: 'Tshiluba',
    subtitle: 'Tshiluba',
  },
] as const;

export function isRegistrationLanguageCode(raw: string): raw is RegistrationLanguageCode {
  return REGISTRATION_LANGUAGES.some((item) => item.code === raw);
}

export const AVATAR_BUCKET_NAME = 'sunga-avatars';
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024; // 5 Mo
export const AVATAR_ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type AvatarMimeType = (typeof AVATAR_ALLOWED_MIME_TYPES)[number];

export function isAllowedAvatarMimeType(mime: string): mime is AvatarMimeType {
  const normalized = mime.trim().toLowerCase();
  return (AVATAR_ALLOWED_MIME_TYPES as readonly string[]).includes(normalized);
}

export function mimeToAvatarExtension(mime: string): 'jpg' | 'png' | 'webp' {
  const normalized = mime.trim().toLowerCase();
  if (normalized === 'image/png') return 'png';
  if (normalized === 'image/webp') return 'webp';
  return 'jpg';
}

export function validateAvatarFileSpec(params: {
  mimeType: string;
  sizeBytes: number;
}): { isValid: boolean; error?: string } {
  if (!isAllowedAvatarMimeType(params.mimeType)) {
    return {
      isValid: false,
      error: 'Format de photo non accepté. Choisissez une image JPEG, PNG ou WEBP.',
    };
  }
  if (params.sizeBytes <= 0) {
    return {
      isValid: false,
      error: 'Le fichier image sélectionné semble vide.',
    };
  }
  if (params.sizeBytes > AVATAR_MAX_BYTES) {
    return {
      isValid: false,
      error: 'Photo trop volumineuse. La taille maximale autorisée est de 5 Mo.',
    };
  }
  return { isValid: true };
}

export function buildSungaAvatarStoragePath(
  authUserId: string,
  mimeType: string,
  uniqueId: string,
): string {
  const safeUid = authUserId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  const safeUnique = uniqueId.trim().replace(/[^a-zA-Z0-9_-]/g, '') || `${Date.now()}`;
  const ext = mimeToAvatarExtension(mimeType);
  return `${safeUid}/avatar-${safeUnique}.${ext}`;
}

export const PROVIDER_BIO_MAX_LENGTH = 500;
export const PROVIDER_MAX_YEARS_EXPERIENCE = 80;

export interface ClientRegisterFormInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  confirmPassword: string;
  commune: string;
  quartier: string;
  acceptedTerms: boolean;
}

export interface ClientRegisterValidationErrors {
  firstName?: string;
  lastName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  commune?: string;
  quartier?: string;
  acceptedTerms?: string;
}

export function isClientRegisterSubmittable(input: ClientRegisterFormInput): boolean {
  return (
    input.firstName.trim().length > 0 &&
    input.lastName.trim().length > 0 &&
    normalizeEmail(input.email).length > 0 &&
    input.password.length >= PASSWORD_MIN_LENGTH &&
    input.confirmPassword.length > 0 &&
    input.acceptedTerms
  );
}

export function validateClientRegisterFields(input: ClientRegisterFormInput): {
  isValid: boolean;
  errors: ClientRegisterValidationErrors;
  normalizedEmail: string;
} {
  const errors: ClientRegisterValidationErrors = {};
  const emailCheck = validateEmailInput(input.email);
  const passwordCheck = validatePasswordInput(input.password);
  const confirmCheck = validatePasswordConfirmation(
    input.password,
    input.confirmPassword,
  );

  if (input.firstName.trim().length < 2) {
    errors.firstName = 'Veuillez saisir votre prénom (2 caractères minimum).';
  }
  if (input.lastName.trim().length < 2) {
    errors.lastName = 'Veuillez saisir votre nom (2 caractères minimum).';
  }
  if (!emailCheck.isValid) {
    errors.email = emailCheck.error;
  }
  if (!passwordCheck.isValid) {
    errors.password = passwordCheck.error;
  }
  if (!confirmCheck.isValid) {
    errors.confirmPassword = confirmCheck.error;
  }
  if (input.quartier.trim().length > 0 && input.quartier.trim().length < 2) {
    errors.quartier = 'Veuillez renseigner un nom de quartier valide.';
  }
  if (!input.acceptedTerms) {
    errors.acceptedTerms =
      "Veuillez accepter les conditions d'utilisation et la politique de confidentialité.";
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    normalizedEmail: emailCheck.normalizedEmail,
  };
}

export type ProviderBillingUnit =
  | 'prestation'
  | 'heure'
  | 'jour'
  | 'forfait'
  | 'devis';

export const PROVIDER_BILLING_UNITS: readonly {
  id: ProviderBillingUnit;
  label: string;
}[] = [
  { id: 'prestation', label: 'Par prestation' },
  { id: 'heure', label: 'Par heure' },
  { id: 'jour', label: 'Par jour' },
  { id: 'forfait', label: 'Forfait' },
  { id: 'devis', label: 'Sur devis' },
] as const;

export interface ProviderAdditionalServiceDraft {
  id: string;
  categoryId: string;
  title: string;
  description: string;
  priceFrom: string;
  priceTo: string;
  currency: 'CDF' | 'USD';
  billingUnit: ProviderBillingUnit;
}

export interface ProviderPortfolioDraftItem {
  id: string;
  mediaType: 'image' | 'video';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  previewUrl: string;
  file?: File;
}

export interface ProviderRegisterFormInput {
  firstName: string;
  lastName: string;
  displayName: string;
  email: string;
  phone?: string;
  password: string;
  confirmPassword: string;
  categoryId: string;
  specialties?: readonly string[];
  primaryServiceDescription?: string;
  primaryBillingUnit?: ProviderBillingUnit;
  additionalServices?: readonly ProviderAdditionalServiceDraft[];
  bio: string;
  yearsExperience: string;
  languages?: readonly string[];
  commune: string;
  quartier: string;
  minPrice: string;
  maxPrice: string;
  serviceAreas: readonly string[];
  portfolioDrafts?: readonly ProviderPortfolioDraftItem[];
  acceptedTerms: boolean;
}

export interface ProviderRegisterValidationErrors {
  firstName?: string;
  lastName?: string;
  displayName?: string;
  email?: string;
  phone?: string;
  password?: string;
  confirmPassword?: string;
  categoryId?: string;
  additionalServices?: string;
  bio?: string;
  yearsExperience?: string;
  commune?: string;
  quartier?: string;
  minPrice?: string;
  maxPrice?: string;
  acceptedTerms?: string;
}

/**
 * Normalise un numéro RDC optionnel vers le format E.164 (+243XXXXXXXXX).
 * Retourne `null` si vide. Retourne `{ valid: false }` si le format est invalide.
 */
export function validateOptionalPhoneE164(rawPhone?: string): {
  isValid: boolean;
  phoneE164: string | null;
  error?: string;
} {
  const trimmed = (rawPhone ?? '').trim();
  if (!trimmed) {
    return { isValid: true, phoneE164: null };
  }
  const digits = trimmed.replace(/\D/g, '');
  let normalizedDigits = digits;
  if (digits.startsWith('243')) {
    normalizedDigits = digits;
  } else if (digits.startsWith('0') && digits.length === 10) {
    normalizedDigits = `243${digits.slice(1)}`;
  } else if (digits.length === 9) {
    normalizedDigits = `243${digits}`;
  }

  if (normalizedDigits.length < 10 || normalizedDigits.length > 15) {
    return {
      isValid: false,
      phoneE164: null,
      error: 'Numéro de téléphone invalide (ex. +243 812 345 678 ou 0812345678).',
    };
  }

  return {
    isValid: true,
    phoneE164: `+${normalizedDigits}`,
  };
}

export function isProviderRegisterSubmittable(input: ProviderRegisterFormInput): boolean {
  return (
    input.firstName.trim().length > 0 &&
    input.lastName.trim().length > 0 &&
    input.displayName.trim().length > 0 &&
    normalizeEmail(input.email).length > 0 &&
    input.password.length >= PASSWORD_MIN_LENGTH &&
    input.confirmPassword.length > 0 &&
    input.categoryId.trim().length > 0 &&
    input.commune.trim().length > 0 &&
    input.quartier.trim().length > 0 &&
    input.acceptedTerms
  );
}

export function validateProviderStep1Personal(input: ProviderRegisterFormInput): {
  isValid: boolean;
  errors: Pick<
    ProviderRegisterValidationErrors,
    'firstName' | 'lastName' | 'email' | 'phone' | 'password' | 'confirmPassword'
  >;
  normalizedEmail: string;
  phoneE164: string | null;
} {
  const errors: Pick<
    ProviderRegisterValidationErrors,
    'firstName' | 'lastName' | 'email' | 'phone' | 'password' | 'confirmPassword'
  > = {};
  const emailCheck = validateEmailInput(input.email);
  const phoneCheck = validateOptionalPhoneE164(input.phone);
  const passwordCheck = validatePasswordInput(input.password);
  const confirmCheck = validatePasswordConfirmation(
    input.password,
    input.confirmPassword,
  );

  if (input.firstName.trim().length < 2) {
    errors.firstName = 'Veuillez saisir votre prénom (2 caractères minimum).';
  }
  if (input.lastName.trim().length < 2) {
    errors.lastName = 'Veuillez saisir votre nom (2 caractères minimum).';
  }
  if (!emailCheck.isValid) {
    errors.email = emailCheck.error;
  }
  if (!phoneCheck.isValid) {
    errors.phone = phoneCheck.error;
  }
  if (!passwordCheck.isValid) {
    errors.password = passwordCheck.error;
  }
  if (!confirmCheck.isValid) {
    errors.confirmPassword = confirmCheck.error;
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    normalizedEmail: emailCheck.normalizedEmail,
    phoneE164: phoneCheck.phoneE164,
  };
}

export function validateProviderStep2Identity(input: ProviderRegisterFormInput): {
  isValid: boolean;
  errors: Pick<ProviderRegisterValidationErrors, 'displayName' | 'bio' | 'yearsExperience'>;
  parsedYearsExperience: number | null;
} {
  const errors: Pick<
    ProviderRegisterValidationErrors,
    'displayName' | 'bio' | 'yearsExperience'
  > = {};

  if (input.displayName.trim().length < 2) {
    errors.displayName =
      "Veuillez saisir votre nom professionnel ou commercial (2 caractères minimum).";
  }
  if (input.bio.trim().length > PROVIDER_BIO_MAX_LENGTH) {
    errors.bio = `La présentation ne doit pas dépasser ${PROVIDER_BIO_MAX_LENGTH} caractères.`;
  }

  let parsedYearsExperience: number | null = null;
  const rawYears = input.yearsExperience.trim();
  if (rawYears.length > 0) {
    if (!/^\d+$/.test(rawYears)) {
      errors.yearsExperience =
        "Indiquez un nombre entier d'années d'expérience (0 à 80).";
    } else {
      const num = Number.parseInt(rawYears, 10);
      if (num < 0 || num > PROVIDER_MAX_YEARS_EXPERIENCE) {
        errors.yearsExperience = `Les années d'expérience doivent être comprises entre 0 et ${PROVIDER_MAX_YEARS_EXPERIENCE}.`;
      } else {
        parsedYearsExperience = num;
      }
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    parsedYearsExperience,
  };
}

export function validateProviderStep3Services(input: ProviderRegisterFormInput): {
  isValid: boolean;
  errors: Pick<
    ProviderRegisterValidationErrors,
    'categoryId' | 'minPrice' | 'maxPrice' | 'additionalServices'
  >;
  parsedMinPrice: number | null;
  parsedMaxPrice: number | null;
} {
  const errors: Pick<
    ProviderRegisterValidationErrors,
    'categoryId' | 'minPrice' | 'maxPrice' | 'additionalServices'
  > = {};

  if (!input.categoryId.trim()) {
    errors.categoryId = 'Veuillez sélectionner votre catégorie principale.';
  }

  let parsedMinPrice: number | null = null;
  const rawMin = input.minPrice.trim();
  if (rawMin.length > 0) {
    const val = Number(rawMin);
    if (!Number.isFinite(val) || val < 0) {
      errors.minPrice = 'Le prix minimum doit être un montant positif en CDF.';
    } else {
      parsedMinPrice = Math.round(val);
    }
  }

  let parsedMaxPrice: number | null = null;
  const rawMax = input.maxPrice.trim();
  if (rawMax.length > 0) {
    const val = Number(rawMax);
    if (!Number.isFinite(val) || val < 0) {
      errors.maxPrice = 'Le prix maximum doit être un montant positif en CDF.';
    } else {
      parsedMaxPrice = Math.round(val);
    }
  }

  if (
    parsedMinPrice !== null &&
    parsedMaxPrice !== null &&
    parsedMaxPrice < parsedMinPrice
  ) {
    errors.maxPrice =
      'Le prix maximum ne peut pas être inférieur au prix minimum.';
  }

  const extras = input.additionalServices ?? [];
  for (const svc of extras) {
    if (!svc.title.trim() || svc.title.trim().length < 2) {
      errors.additionalServices =
        'Chaque service supplémentaire doit avoir un titre (2 caractères minimum).';
      break;
    }
    const pFrom = svc.priceFrom.trim() ? Number(svc.priceFrom.trim()) : null;
    const pTo = svc.priceTo.trim() ? Number(svc.priceTo.trim()) : null;
    if (
      (pFrom !== null && (!Number.isFinite(pFrom) || pFrom < 0)) ||
      (pTo !== null && (!Number.isFinite(pTo) || pTo < 0))
    ) {
      errors.additionalServices =
        'Les tarifs des services supplémentaires doivent être positifs.';
      break;
    }
    if (pFrom !== null && pTo !== null && pTo < pFrom) {
      errors.additionalServices =
        'Le tarif maximum d’un service ne peut pas être inférieur au minimum.';
      break;
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    parsedMinPrice,
    parsedMaxPrice,
  };
}

export function validateProviderStep4Zone(input: ProviderRegisterFormInput): {
  isValid: boolean;
  errors: Pick<ProviderRegisterValidationErrors, 'commune' | 'quartier'>;
} {
  const errors: Pick<ProviderRegisterValidationErrors, 'commune' | 'quartier'> = {};
  if (!input.commune.trim()) {
    errors.commune = 'Veuillez sélectionner votre commune à Kinshasa.';
  }
  if (input.quartier.trim().length < 2) {
    errors.quartier = 'Veuillez renseigner votre quartier (2 caractères minimum).';
  }
  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateProviderRegisterFields(input: ProviderRegisterFormInput): {
  isValid: boolean;
  errors: ProviderRegisterValidationErrors;
  normalizedEmail: string;
  phoneE164: string | null;
  parsedYearsExperience: number | null;
  parsedMinPrice: number | null;
  parsedMaxPrice: number | null;
} {
  const s1 = validateProviderStep1Personal(input);
  const s2 = validateProviderStep2Identity(input);
  const s3 = validateProviderStep3Services(input);
  const s4 = validateProviderStep4Zone(input);

  const errors: ProviderRegisterValidationErrors = {
    ...s1.errors,
    ...s2.errors,
    ...s3.errors,
    ...s4.errors,
  };

  if (!input.acceptedTerms) {
    errors.acceptedTerms =
      "Veuillez accepter les conditions d'utilisation et la politique de confidentialité.";
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    normalizedEmail: s1.normalizedEmail,
    phoneE164: s1.phoneE164,
    parsedYearsExperience: s2.parsedYearsExperience,
    parsedMinPrice: s3.parsedMinPrice,
    parsedMaxPrice: s3.parsedMaxPrice,
  };
}


