import { CountryDialCode, DEFAULT_COUNTRY_CODE } from '../data/countryCodes';

export type AccountType = 'client' | 'provider';

export interface LoginValidationErrors {
  phone?: string;
  password?: string;
}

export interface LoginValidationResult {
  isValid: boolean;
  errors: LoginValidationErrors;
  sanitizedDigits: string;
}

export interface LoginAttemptOutcome {
  status: 'validation_error' | 'demo_only';
  message: string;
  errors?: LoginValidationErrors;
}

export interface RegisterFormInput {
  accountType: AccountType | null;
  lastName: string;
  middleName: string;
  firstName: string;
  phone: string;
  password: string;
  confirmPassword: string;
  commune: string;
  quartier: string;
}

export interface RegisterValidationErrors {
  accountType?: string;
  lastName?: string;
  middleName?: string;
  firstName?: string;
  phone?: string;
  password?: string;
  confirmPassword?: string;
  commune?: string;
  quartier?: string;
}

export interface RegisterValidationResult {
  isValid: boolean;
  errors: RegisterValidationErrors;
  sanitizedDigits: string;
}

export interface RegisterAttemptOutcome {
  status: 'validation_error' | 'demo_only';
  message: string;
  errors?: RegisterValidationErrors;
}

/**
 * Extrait uniquement les chiffres d'un numéro saisi.
 */
export function sanitizePhoneDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

/**
 * Formate l'affichage local du numéro en groupes lisibles (ex. "812 345 678")
 * sans jamais exposer le numéro publiquement en dehors du champ de saisie.
 */
export function formatPhoneDisplay(raw: string, maxDigits = 9): string {
  const digits = sanitizePhoneDigits(raw).slice(0, maxDigits);
  const parts: string[] = [];
  for (let i = 0; i < digits.length; i += 3) {
    parts.push(digits.slice(i, i + 3));
  }
  return parts.join(' ');
}

/**
 * Détermine si les champs obligatoires de connexion contiennent une saisie non vide
 * afin d'activer ou désactiver le bouton "Se connecter".
 */
export function isLoginFormSubmittable(phoneInput: string, passwordInput: string): boolean {
  const digits = sanitizePhoneDigits(phoneInput);
  return digits.length > 0 && passwordInput.trim().length > 0;
}

/**
 * Valide localement les identifiants de connexion avant tout appel réseau futur.
 * Les messages restent clairs et ne divulguent jamais le numéro complet.
 */
export function validateLoginFields(
  phoneInput: string,
  passwordInput: string,
  country: CountryDialCode = DEFAULT_COUNTRY_CODE,
): LoginValidationResult {
  const errors: LoginValidationErrors = {};
  const digits = sanitizePhoneDigits(phoneInput);

  if (digits.length === 0) {
    errors.phone = 'Veuillez saisir votre numéro de téléphone.';
  } else if (digits.length < country.minDigits) {
    errors.phone = `Le numéro doit contenir au moins ${country.minDigits} chiffres pour l'indicatif ${country.dialCode}.`;
  } else if (digits.length > country.maxDigits) {
    errors.phone = `Le numéro ne doit pas dépasser ${country.maxDigits} chiffres pour l'indicatif ${country.dialCode}.`;
  }

  if (passwordInput.length === 0) {
    errors.password = 'Veuillez saisir votre mot de passe.';
  } else if (passwordInput.length < 6) {
    errors.password = 'Le mot de passe doit contenir au moins 6 caractères.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    sanitizedDigits: digits,
  };
}

/**
 * Point d'intégration isolé pour le futur service d'authentification SUNGA.
 * Aucun backend n'est connecté à ce stade ; aucun mot de passe n'est stocké localement.
 */
export async function executeIsolatedLogin(params: {
  phoneInput: string;
  passwordInput: string;
  country: CountryDialCode;
  delayMs?: number;
}): Promise<LoginAttemptOutcome> {
  const validation = validateLoginFields(
    params.phoneInput,
    params.passwordInput,
    params.country,
  );

  if (!validation.isValid) {
    return {
      status: 'validation_error',
      message: 'Veuillez vérifier les informations saisies.',
      errors: validation.errors,
    };
  }

  const waitMs = params.delayMs ?? 900;
  if (waitMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }

  // Remplacer ce retour de démonstration par l'appel réel à l'API SUNGA lors de la phase backend.
  return {
    status: 'demo_only',
    message:
      "Validation locale réussie (mode démonstration). La connexion réelle sera activée lors de l'intégration du serveur SUNGA.",
  };
}

/**
 * Vérifie que tous les champs obligatoires d'inscription sont renseignés
 * afin de contrôler l'état actif/désactivé du bouton "Créer mon compte".
 * Le postnom reste facultatif selon les usages d'inscription.
 */
export function isRegisterFormSubmittable(input: RegisterFormInput): boolean {
  const digits = sanitizePhoneDigits(input.phone);
  return (
    input.accountType !== null &&
    input.lastName.trim().length > 0 &&
    input.firstName.trim().length > 0 &&
    digits.length > 0 &&
    input.password.length > 0 &&
    input.confirmPassword.length > 0 &&
    input.commune.trim().length > 0 &&
    input.quartier.trim().length > 0
  );
}

/**
 * Valide localement tous les champs du formulaire d'inscription SUNGA.
 */
export function validateRegisterFields(
  input: RegisterFormInput,
  country: CountryDialCode = DEFAULT_COUNTRY_CODE,
): RegisterValidationResult {
  const errors: RegisterValidationErrors = {};
  const digits = sanitizePhoneDigits(input.phone);

  if (!input.accountType) {
    errors.accountType = 'Veuillez choisir un type de compte (Client ou Prestataire).';
  }

  if (input.lastName.trim().length < 2) {
    errors.lastName = 'Veuillez saisir votre nom (2 caractères minimum).';
  }

  if (input.firstName.trim().length < 2) {
    errors.firstName = 'Veuillez saisir votre prénom (2 caractères minimum).';
  }

  if (digits.length === 0) {
    errors.phone = 'Veuillez saisir votre numéro de téléphone.';
  } else if (digits.length < country.minDigits) {
    errors.phone = `Le numéro doit contenir au moins ${country.minDigits} chiffres pour l'indicatif ${country.dialCode}.`;
  } else if (digits.length > country.maxDigits) {
    errors.phone = `Le numéro ne doit pas dépasser ${country.maxDigits} chiffres pour l'indicatif ${country.dialCode}.`;
  }

  if (input.password.length === 0) {
    errors.password = 'Veuillez choisir un mot de passe.';
  } else if (input.password.length < 6) {
    errors.password = 'Le mot de passe doit contenir au moins 6 caractères.';
  }

  if (input.confirmPassword.length === 0) {
    errors.confirmPassword = 'Veuillez confirmer votre mot de passe.';
  } else if (input.confirmPassword !== input.password) {
    errors.confirmPassword = 'Les deux mots de passe ne correspondent pas.';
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
    sanitizedDigits: digits,
  };
}

/**
 * Point d'intégration isolé pour le futur enregistrement utilisateur SUNGA.
 * Ne contacte aucun serveur et ne conserve aucun mot de passe localement.
 */
export async function executeIsolatedRegister(params: {
  input: RegisterFormInput;
  country: CountryDialCode;
  delayMs?: number;
}): Promise<RegisterAttemptOutcome> {
  const validation = validateRegisterFields(params.input, params.country);

  if (!validation.isValid) {
    return {
      status: 'validation_error',
      message: 'Veuillez corriger les champs signalés avant de continuer.',
      errors: validation.errors,
    };
  }

  const waitMs = params.delayMs ?? 900;
  if (waitMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }

  // Remplacer ce retour de démonstration par l'appel réel à l'API d'inscription SUNGA.
  return {
    status: 'demo_only',
    message:
      "Formulaire valide (mode démonstration). L'inscription réelle sera activée ultérieurement lors de la connexion au serveur SUNGA.",
  };
}
