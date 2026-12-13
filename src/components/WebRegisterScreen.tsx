import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { getRegisterFlowCopy } from '../i18n/registerLocales';
import { useSungaI18n } from '../i18n';
import {
  blobToDataUrl,
  clearPendingRegistrationDraft,
  fetchActiveCategories,
  finalizeSungaRegistration,
  RegistrationFailureStage,
  savePendingRegistrationDraft,
  SupabaseCategoryOption,
} from '../services/registrationService';
import {
  getAuthCallbackRedirectUrl,
  resendSignupConfirmationEmail,
  signUpWithEmailPassword,
} from '../services/supabaseClient';
import {
  AccountType,
  ClientRegisterFormInput,
  isRegistrationLanguageCode,
  ProviderRegisterFormInput,
  RegistrationLanguageCode,
} from '../utils/authValidation';
import { SelectedAvatarAsset } from './auth/WebAvatarPickerCropper';
import { WebClientRegistrationForm } from './auth/WebClientRegistrationForm';
import { WebProviderRegistrationForm } from './auth/WebProviderRegistrationForm';
import { WebRegistrationLanguageStep } from './auth/WebRegistrationLanguageStep';
import { WebRegistrationRoleStep } from './auth/WebRegistrationRoleStep';
import { WebVerifyEmailPendingCard } from './auth/WebVerifyEmailPendingCard';
import { WebBrandHeader } from './WebBrandHeader';
import { WebGlassCard } from './WebGlassCard';

export interface RegisterSuccessSeed {
  authUserId: string;
  preferredLanguage: RegistrationLanguageCode;
  accountType: AccountType;
  lastName: string;
  middleName: string;
  firstName: string;
  displayName?: string;
  email: string;
  commune: string;
  quartier: string;
  avatarPath?: string | null;
  avatarPublicUrl?: string | null;
  category?: SupabaseCategoryOption | null;
  deferredCategory?: SupabaseCategoryOption | null;
  bio?: string;
  yearsExperience?: number | null;
  minPrice?: number | null;
  maxPrice?: number | null;
  serviceAreas?: readonly string[];
  warnings?: readonly string[];
}

interface WebRegisterScreenProps {
  onNavigateToLogin: (prefillEmail?: string) => void;
  onRegisterSuccess: (seed: RegisterSuccessSeed) => void;
}

type RegisterStep =
  | 'language'
  | 'account_type'
  | 'details'
  | 'verify_email'
  | 'finalizing';

const STEP_ORDER: readonly RegisterStep[] = [
  'language',
  'account_type',
  'details',
  'verify_email',
  'finalizing',
];

export const WebRegisterScreen: React.FC<WebRegisterScreenProps> = ({
  onNavigateToLogin,
  onRegisterSuccess,
}) => {
  const { language, setLanguage } = useSungaI18n();

  const [step, setStep] = useState<RegisterStep>('language');
  const [preferredLanguage, setPreferredLanguage] =
    useState<RegistrationLanguageCode>(() =>
      isRegistrationLanguageCode(language) ? language : 'fr',
    );
  const [accountType, setAccountType] = useState<AccountType | null>(null);

  // État conservé entre les étapes pour le formulaire Client
  const [clientForm, setClientForm] = useState<ClientRegisterFormInput>({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
    commune: '',
    quartier: '',
    acceptedTerms: false,
  });

  // État conservé entre les étapes pour le formulaire Prestataire
  const [providerForm, setProviderForm] = useState<ProviderRegisterFormInput>({
    firstName: '',
    lastName: '',
    displayName: '',
    email: '',
    password: '',
    confirmPassword: '',
    categoryId: '',
    bio: '',
    yearsExperience: '',
    commune: '',
    quartier: '',
    minPrice: '',
    maxPrice: '',
    serviceAreas: [],
    acceptedTerms: false,
  });

  const [parsedProviderNumbers, setParsedProviderNumbers] = useState<{
    yearsExperience: number | null;
    minPrice: number | null;
    maxPrice: number | null;
  }>({
    yearsExperience: null,
    minPrice: null,
    maxPrice: null,
  });

  const [avatar, setAvatar] = useState<SelectedAvatarAsset | null>(null);
  const [uploadedAvatarPath, setUploadedAvatarPath] = useState<string | null>(null);

  // Catégories réelles depuis public.categories
  const [categories, setCategories] = useState<readonly SupabaseCategoryOption[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);

  // État vérification par lien e-mail
  const [pendingEmail, setPendingEmail] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [verifyStatusMessage, setVerifyStatusMessage] = useState<string | null>(null);
  const [verifyErrorMessage, setVerifyErrorMessage] = useState<string | null>(null);

  // État Finalisation & Reprise idempotente
  const [verifiedUserId, setVerifiedUserId] = useState<string | null>(null);
  const [finalizationError, setFinalizationError] =
    useState<RegistrationFailureStage | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const copy = useMemo(() => getRegisterFlowCopy(preferredLanguage), [preferredLanguage]);

  const loadCategoriesFromSupabase = async () => {
    setCategoriesLoading(true);
    setCategoriesError(null);
    try {
      const res = await fetchActiveCategories();
      setCategories(res.categories);
      if (!res.isAvailable && res.errorMessage) {
        setCategoriesError(res.errorMessage);
      }
    } finally {
      setCategoriesLoading(false);
    }
  };

  useEffect(() => {
    if (accountType === 'provider' && step === 'details' && categories.length === 0) {
      void loadCategoriesFromSupabase();
    }
  }, [accountType, step, categories.length]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const handleSelectLanguage = (code: RegistrationLanguageCode) => {
    setPreferredLanguage(code);
    void setLanguage(code);
  };

  const buildInformativeMetadata = () => {
    if (accountType === 'provider') {
      return {
        account_type: 'provider' as const,
        preferred_language: preferredLanguage,
        first_name: providerForm.firstName.trim(),
        last_name: providerForm.lastName.trim(),
        display_name: providerForm.displayName.trim(),
        commune: providerForm.commune,
        quartier: providerForm.quartier.trim(),
      };
    }
    return {
      account_type: 'client' as const,
      preferred_language: preferredLanguage,
      first_name: clientForm.firstName.trim(),
      last_name: clientForm.lastName.trim(),
      commune: clientForm.commune,
      quartier: clientForm.quartier.trim(),
    };
  };

  const runFinalization = async (
    authUserId: string,
    emailConfirmed: string,
    skipAvatar = false,
  ) => {
    setStep('finalizing');
    setFinalizationError(null);
    setIsLoading(true);

    const selectedCategory =
      accountType === 'provider'
        ? categories.find((c) => c.id === providerForm.categoryId) ?? null
        : null;

    try {
      const result = await finalizeSungaRegistration({
        preferredLanguage,
        accountType: accountType ?? 'client',
        firstName:
          accountType === 'provider'
            ? providerForm.firstName
            : clientForm.firstName,
        lastName:
          accountType === 'provider'
            ? providerForm.lastName
            : clientForm.lastName,
        email: emailConfirmed,
        commune:
          accountType === 'provider'
            ? providerForm.commune
            : clientForm.commune,
        quartier:
          accountType === 'provider'
            ? providerForm.quartier
            : clientForm.quartier,
        avatar: skipAvatar ? null : avatar?.upload ?? null,
        existingAvatarPath: skipAvatar ? null : uploadedAvatarPath,
        displayName:
          accountType === 'provider' ? providerForm.displayName : undefined,
        category: selectedCategory,
        bio: accountType === 'provider' ? providerForm.bio : undefined,
        yearsExperience:
          accountType === 'provider'
            ? parsedProviderNumbers.yearsExperience
            : null,
        minPrice:
          accountType === 'provider' ? parsedProviderNumbers.minPrice : null,
        maxPrice:
          accountType === 'provider' ? parsedProviderNumbers.maxPrice : null,
        serviceAreas:
          accountType === 'provider' ? providerForm.serviceAreas : [],
      });

      if (result.avatarPath) {
        setUploadedAvatarPath(result.avatarPath);
      }

      if (!result.success) {
        setFinalizationError(
          result.failure ?? {
            stage: 'profile',
            message: 'Impossible de finaliser la création de votre profil.',
          },
        );
        return;
      }

      clearPendingRegistrationDraft();

      onRegisterSuccess({
        authUserId: result.authUserId ?? authUserId,
        preferredLanguage,
        accountType: accountType ?? 'client',
        lastName:
          accountType === 'provider'
            ? providerForm.lastName.trim()
            : clientForm.lastName.trim(),
        middleName: '',
        firstName:
          accountType === 'provider'
            ? providerForm.firstName.trim()
            : clientForm.firstName.trim(),
        displayName:
          accountType === 'provider'
            ? providerForm.displayName.trim()
            : undefined,
        email: emailConfirmed,
        commune:
          accountType === 'provider'
            ? providerForm.commune
            : clientForm.commune,
        quartier:
          accountType === 'provider'
            ? providerForm.quartier.trim()
            : clientForm.quartier.trim(),
        avatarPath: result.avatarPath ?? null,
        avatarPublicUrl:
          result.avatarPublicUrl ?? (skipAvatar ? null : avatar?.previewUrl ?? null),
        category: selectedCategory,
        deferredCategory: result.deferredCategory ?? null,
        bio: accountType === 'provider' ? providerForm.bio.trim() : undefined,
        yearsExperience: parsedProviderNumbers.yearsExperience,
        minPrice: parsedProviderNumbers.minPrice,
        maxPrice: parsedProviderNumbers.maxPrice,
        serviceAreas:
          accountType === 'provider' ? providerForm.serviceAreas : [],
        warnings: result.warnings,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignUpAndSendConfirmationLink = async (
    normalizedEmail: string,
    password: string,
    providerNumbers?: {
      yearsExperience: number | null;
      minPrice: number | null;
      maxPrice: number | null;
    },
  ) => {
    setNoticeMessage(null);
    setVerifyStatusMessage(null);
    setVerifyErrorMessage(null);
    setIsLoading(true);

    try {
      const selectedCategory =
        accountType === 'provider'
          ? categories.find((c) => c.id === providerForm.categoryId) ?? null
          : null;

      // Sauvegarder temporairement les infos non sensibles du profil (jamais le mot de passe)
      // pour finaliser automatiquement lors du retour via /auth/callback
      const avatarDataUrl = avatar?.upload
        ? await blobToDataUrl(avatar.upload.blob)
        : null;

      savePendingRegistrationDraft({
        email: normalizedEmail,
        preferredLanguage,
        accountType: accountType ?? 'client',
        firstName:
          accountType === 'provider'
            ? providerForm.firstName
            : clientForm.firstName,
        lastName:
          accountType === 'provider'
            ? providerForm.lastName
            : clientForm.lastName,
        commune:
          accountType === 'provider'
            ? providerForm.commune
            : clientForm.commune,
        quartier:
          accountType === 'provider'
            ? providerForm.quartier
            : clientForm.quartier,
        displayName:
          accountType === 'provider' ? providerForm.displayName : undefined,
        category: selectedCategory,
        bio: accountType === 'provider' ? providerForm.bio : undefined,
        yearsExperience: providerNumbers?.yearsExperience ?? null,
        minPrice: providerNumbers?.minPrice ?? null,
        maxPrice: providerNumbers?.maxPrice ?? null,
        serviceAreas:
          accountType === 'provider' ? providerForm.serviceAreas : [],
        avatarDataUrl,
        avatarMimeType: avatar?.upload.mimeType ?? null,
        avatarSizeBytes: avatar?.upload.sizeBytes ?? null,
        savedAtIso: new Date().toISOString(),
      });

      const outcome = await signUpWithEmailPassword({
        email: normalizedEmail,
        password,
        emailRedirectTo: getAuthCallbackRedirectUrl(),
        metadata: buildInformativeMetadata(),
      });

      if (!outcome.success) {
        setNoticeMessage(
          outcome.errorMessage ||
            "Impossible de créer votre compte et d'envoyer le lien de confirmation.",
        );
        return;
      }

      setPendingEmail(normalizedEmail);

      // Cas où la confirmation par e-mail est déjà validée et une session existe
      if (!outcome.requiresEmailConfirmation && outcome.session && outcome.user) {
        setVerifiedUserId(outcome.user.id);
        await runFinalization(
          outcome.user.id,
          outcome.user.email ?? normalizedEmail,
          false,
        );
        return;
      }

      // Cas nominal : Supabase a envoyé un lien de confirmation par e-mail
      setResendCooldown(60);
      setStep('verify_email');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendConfirmationLink = async () => {
    if (isLoading || resendCooldown > 0 || !pendingEmail) return;
    setIsLoading(true);
    setVerifyStatusMessage(null);
    setVerifyErrorMessage(null);

    try {
      const outcome = await resendSignupConfirmationEmail({
        email: pendingEmail,
        emailRedirectTo: getAuthCallbackRedirectUrl(),
      });

      if (!outcome.success) {
        setVerifyErrorMessage(
          outcome.errorMessage ||
            "Impossible de renvoyer l'e-mail de confirmation.",
        );
        return;
      }

      setResendCooldown(60);
      setVerifyStatusMessage(
        `Un nouveau lien de confirmation vient d'être envoyé à ${pendingEmail}.`,
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleBackNavigation = () => {
    setNoticeMessage(null);
    setVerifyStatusMessage(null);
    setVerifyErrorMessage(null);

    if (step === 'language') {
      onNavigateToLogin();
      return;
    }
    if (step === 'account_type') {
      setStep('language');
      return;
    }
    if (step === 'details') {
      setStep('account_type');
      return;
    }
    if (step === 'verify_email') {
      setStep('details');
      return;
    }
    if (step === 'finalizing' && !verifiedUserId) {
      setStep('verify_email');
    }
  };

  const currentStepNumber = STEP_ORDER.indexOf(step) + 1;
  const totalSteps = 5;
  const progressPercent = Math.round((currentStepNumber / totalSteps) * 100);

  const cardWidthClass =
    step === 'account_type' || (step === 'details' && accountType === 'provider')
      ? 'max-w-[680px]'
      : 'max-w-[540px]';

  return (
    <main className={`relative z-10 mx-auto flex w-full ${cardWidthClass} flex-col items-center`}>
      {/* Barre supérieure retour + indicateur de progression */}
      <div className="mb-3 flex w-full items-center justify-between gap-3">
        {step !== 'finalizing' || !verifiedUserId ? (
          <button
            type="button"
            onClick={handleBackNavigation}
            className="inline-flex min-h-[46px] cursor-pointer items-center gap-2 rounded-xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121829] px-4 py-2 text-[0.9375rem] font-medium text-[#000000] dark:text-[#FFFFFF] transition-colors hover:border-[#FF7900] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7900]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>
              {step === 'verify_email' ? copy.editEmailButton : copy.backLabel}
            </span>
          </button>
        ) : (
          <div />
        )}

        <span className="text-[0.875rem] font-bold text-[#737373] dark:text-[#CBD5E1] tabular-nums">
          {copy.stepIndicator(currentStepNumber, totalSteps)}
        </span>
      </div>

      <WebBrandHeader showTagline={false} />

      <WebGlassCard maxWidthClass={cardWidthClass}>
        {/* Barre de progression visuelle */}
        <div
          aria-hidden="true"
          className="mb-6 h-1.5 w-full overflow-hidden rounded-full bg-[#F2F2F2] dark:bg-[#1E293B]"
        >
          <div
            className="h-full rounded-full bg-[#FF7900] transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Étape 1 : Choix de la langue */}
        {step === 'language' ? (
          <WebRegistrationLanguageStep
            selectedLanguage={preferredLanguage}
            copy={copy}
            onSelectLanguage={handleSelectLanguage}
            onContinue={() => setStep('account_type')}
            onNavigateToLogin={() => onNavigateToLogin()}
          />
        ) : null}

        {/* Étape 2 : Choix du type de compte */}
        {step === 'account_type' ? (
          <WebRegistrationRoleStep
            selectedRole={accountType}
            copy={copy}
            onSelectRole={(role) => setAccountType(role)}
            onContinue={() => {
              if (accountType) setStep('details');
            }}
          />
        ) : null}

        {/* Étape 3A : Formulaire Client */}
        {step === 'details' && accountType === 'client' ? (
          <WebClientRegistrationForm
            copy={copy}
            value={clientForm}
            avatar={avatar}
            isLoading={isLoading}
            noticeMessage={noticeMessage}
            onChangeValue={setClientForm}
            onChangeAvatar={setAvatar}
            onSubmit={(normalizedEmail) => {
              setClientForm((prev) => ({ ...prev, email: normalizedEmail }));
              void handleSignUpAndSendConfirmationLink(
                normalizedEmail,
                clientForm.password,
              );
            }}
          />
        ) : null}

        {/* Étape 3B : Formulaire Prestataire */}
        {step === 'details' && accountType === 'provider' ? (
          <WebProviderRegistrationForm
            copy={copy}
            value={providerForm}
            avatar={avatar}
            categories={categories}
            categoriesLoading={categoriesLoading}
            categoriesError={categoriesError}
            isLoading={isLoading}
            noticeMessage={noticeMessage}
            onRetryCategories={() => void loadCategoriesFromSupabase()}
            onChangeValue={setProviderForm}
            onChangeAvatar={setAvatar}
            onSubmit={({
              normalizedEmail,
              yearsExperience,
              minPrice,
              maxPrice,
            }) => {
              setProviderForm((prev) => ({ ...prev, email: normalizedEmail }));
              const nums = { yearsExperience, minPrice, maxPrice };
              setParsedProviderNumbers(nums);
              void handleSignUpAndSendConfirmationLink(
                normalizedEmail,
                providerForm.password,
                nums,
              );
            }}
          />
        ) : null}

        {/* Étape 4 : Vérification par lien envoyé par e-mail */}
        {step === 'verify_email' ? (
          <WebVerifyEmailPendingCard
            copy={copy}
            email={pendingEmail}
            resendCooldownSeconds={resendCooldown}
            isResending={isLoading}
            statusMessage={verifyStatusMessage}
            errorMessage={verifyErrorMessage}
            onResendEmail={() => void handleResendConfirmationLink()}
            onEditEmail={() => {
              setStep('details');
              setVerifyStatusMessage(null);
              setVerifyErrorMessage(null);
            }}
            onNavigateToLogin={() => onNavigateToLogin(pendingEmail)}
          />
        ) : null}

        {/* Étape 5 : Finalisation et reprise idempotente en cas d'erreur */}
        {step === 'finalizing' ? (
          <div className="py-4 text-center">
            {!finalizationError ? (
              <>
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FF7900]/12 text-[#FF7900]">
                  <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
                </div>
                <h2 className="text-[1.375rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
                  {copy.finalizingTitle}
                </h2>
                <p className="mt-2 text-[0.9375rem] leading-6 text-[#4D4D4D] dark:text-[#CBD5E1]">
                  {copy.finalizingSubtitle}
                </p>
              </>
            ) : (
              <>
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#C62828]">
                  <AlertCircle className="h-7 w-7" aria-hidden="true" />
                </div>
                <h2 className="text-[1.375rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
                  Finalisation interrompue
                </h2>
                <p className="mt-2 text-[0.9375rem] leading-6 text-[#4D4D4D] dark:text-[#CBD5E1]">
                  {finalizationError.message}
                </p>
                <p className="mt-2 text-[0.8125rem] font-medium text-[#737373] dark:text-[#94A3B8]">
                  Votre e-mail est déjà confirmé et votre session reste active :
                  aucun deuxième compte ne sera créé.
                </p>

                <div className="mt-5 space-y-2.5">
                  <button
                    type="button"
                    disabled={isLoading || !verifiedUserId}
                    onClick={() => {
                      if (verifiedUserId) {
                        void runFinalization(verifiedUserId, pendingEmail, false);
                      }
                    }}
                    className="flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#FF7900] px-5 font-bold text-[#FFFFFF] hover:bg-[#FF922E] disabled:opacity-60"
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    <span>{copy.retryFinalizationButton}</span>
                  </button>

                  {finalizationError.stage === 'avatar' ? (
                    <button
                      type="button"
                      disabled={isLoading || !verifiedUserId}
                      onClick={() => {
                        if (verifiedUserId) {
                          void runFinalization(verifiedUserId, pendingEmail, true);
                        }
                      }}
                      className="flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-2xl border-[1.5px] border-[#D9D9D9] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#121A2C] px-5 font-bold text-[#000000] dark:text-[#FFFFFF] hover:border-[#FF7900]"
                    >
                      {copy.continueWithoutPhotoButton}
                    </button>
                  ) : null}
                </div>
              </>
            )}
          </div>
        ) : null}
      </WebGlassCard>
    </main>
  );
};
