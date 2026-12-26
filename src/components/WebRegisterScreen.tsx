import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
} from 'lucide-react';
import { SungaBrandMark } from './SungaBrandMark';
import { SungaLoader } from './SungaLoader';
import { getRegisterFlowCopy } from '../i18n/registerLocales';
import { useSungaI18n } from '../i18n';
import {
  AdditionalServiceRegistrationInput,
  blobToDataUrl,
  clearPendingRegistrationDraft,
  fetchActiveCategories,
  finalizeClientRegistration,
  finalizeProviderRegistration,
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
import {
  WebClientRegistrationForm,
} from './auth/WebClientRegistrationForm';
import {
  PROVIDER_STEPS,
  ProviderProfileSubStep,
  WebProviderRegistrationForm,
} from './auth/WebProviderRegistrationForm';
import { WebRegistrationLanguageStep } from './auth/WebRegistrationLanguageStep';
import { WebRegistrationRoleStep } from './auth/WebRegistrationRoleStep';
import { WebVerifyEmailPendingCard } from './auth/WebVerifyEmailPendingCard';
import { WebPrimaryButton } from './WebPrimaryButton';

export interface RegisterSuccessSeed {
  authUserId: string;
  preferredLanguage: string;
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

type ProfileSubStep = ProviderProfileSubStep;

export const WebRegisterScreen: React.FC<WebRegisterScreenProps> = ({
  onNavigateToLogin,
  onRegisterSuccess,
}) => {
  const { language, setLanguage } = useSungaI18n();
  const submitLockRef = useRef(false);

  const [step, setStep] = useState<RegisterStep>('language');
  const [profileSubStep, setProfileSubStep] = useState<ProfileSubStep>('personal');
  const [preferredLanguage, setPreferredLanguage] =
    useState<RegistrationLanguageCode>(() =>
      isRegistrationLanguageCode(language) ? language : 'fr',
    );
  const [accountType, setAccountType] = useState<AccountType | null>(null);

  // État conservé pour le formulaire Client (rapide, sans champs métier)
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

  // État conservé entre les 5 étapes pour le formulaire Prestataire
  const [providerForm, setProviderForm] = useState<ProviderRegisterFormInput>({
    firstName: '',
    lastName: '',
    displayName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    categoryId: '',
    specialties: [],
    primaryServiceDescription: '',
    primaryBillingUnit: 'prestation',
    additionalServices: [],
    bio: '',
    yearsExperience: '',
    languages: [],
    commune: '',
    quartier: '',
    minPrice: '',
    maxPrice: '',
    serviceAreas: [],
    portfolioDrafts: [],
    acceptedTerms: false,
  });

  const [parsedProviderNumbers, setParsedProviderNumbers] = useState<{
    phoneE164: string | null;
    yearsExperience: number | null;
    minPrice: number | null;
    maxPrice: number | null;
  }>({
    phoneE164: null,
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
        city: 'Kinshasa',
        commune: providerForm.commune,
        neighborhood: providerForm.quartier.trim(),
        quartier: providerForm.quartier.trim(),
      };
    }
    return {
      account_type: 'client' as const,
      preferred_language: preferredLanguage,
      first_name: clientForm.firstName.trim(),
      last_name: clientForm.lastName.trim(),
      city: 'Kinshasa',
      commune: clientForm.commune,
      neighborhood: clientForm.quartier.trim(),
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

    const mappedExtraServices: AdditionalServiceRegistrationInput[] =
      accountType === 'provider'
        ? (providerForm.additionalServices ?? [])
            .filter((s) => s.title.trim().length >= 2)
            .map((s) => ({
              categoryId: s.categoryId || providerForm.categoryId,
              title: s.title.trim(),
              description: s.description.trim() || undefined,
              priceFrom: s.priceFrom.trim() ? Number(s.priceFrom.trim()) : null,
              priceTo: s.priceTo.trim() ? Number(s.priceTo.trim()) : null,
              currency: s.currency,
              billingUnit: s.billingUnit,
            }))
        : [];

    try {
      const result =
        accountType === 'provider'
          ? await finalizeProviderRegistration({
              preferredLanguage,
              firstName: providerForm.firstName,
              lastName: providerForm.lastName,
              email: emailConfirmed,
              phoneE164: parsedProviderNumbers.phoneE164,
              commune: providerForm.commune,
              quartier: providerForm.quartier,
              avatar: skipAvatar ? null : avatar?.upload ?? null,
              existingAvatarPath: skipAvatar ? null : uploadedAvatarPath,
              displayName: providerForm.displayName,
              category: selectedCategory,
              primaryServiceDescription: providerForm.primaryServiceDescription,
              primaryBillingUnit: providerForm.primaryBillingUnit,
              specialties: providerForm.specialties ?? [],
              languages: providerForm.languages ?? [],
              additionalServices: mappedExtraServices,
              bio: providerForm.bio,
              yearsExperience: parsedProviderNumbers.yearsExperience,
              minPrice: parsedProviderNumbers.minPrice,
              maxPrice: parsedProviderNumbers.maxPrice,
              serviceAreas: providerForm.serviceAreas,
            })
          : await finalizeClientRegistration({
              preferredLanguage,
              firstName: clientForm.firstName,
              lastName: clientForm.lastName,
              email: emailConfirmed,
              commune: clientForm.commune,
              quartier: clientForm.quartier,
              avatar: null,
              existingAvatarPath: null,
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
      phoneE164: string | null;
      yearsExperience: number | null;
      minPrice: number | null;
      maxPrice: number | null;
    },
  ) => {
    if (submitLockRef.current || isLoading) return;
    submitLockRef.current = true;
    setNoticeMessage(null);
    setVerifyStatusMessage(null);
    setVerifyErrorMessage(null);
    setIsLoading(true);

    try {
      const selectedCategory =
        accountType === 'provider'
          ? categories.find((c) => c.id === providerForm.categoryId) ?? null
          : null;

      const avatarDataUrl =
        accountType === 'provider' && avatar?.upload
          ? await blobToDataUrl(avatar.upload.blob)
          : null;

      const mappedExtraServices: AdditionalServiceRegistrationInput[] =
        accountType === 'provider'
          ? (providerForm.additionalServices ?? [])
              .filter((s) => s.title.trim().length >= 2)
              .map((s) => ({
                categoryId: s.categoryId || providerForm.categoryId,
                title: s.title.trim(),
                description: s.description.trim() || undefined,
                priceFrom: s.priceFrom.trim() ? Number(s.priceFrom.trim()) : null,
                priceTo: s.priceTo.trim() ? Number(s.priceTo.trim()) : null,
                currency: s.currency,
                billingUnit: s.billingUnit,
              }))
          : [];

      // Sauvegarder temporairement les infos non sensibles du profil (jamais le mot de passe)
      // pour finaliser automatiquement lors du retour via /auth/callback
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
        phoneE164:
          accountType === 'provider' ? (providerNumbers?.phoneE164 ?? null) : null,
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
        primaryServiceDescription:
          accountType === 'provider'
            ? providerForm.primaryServiceDescription
            : undefined,
        primaryBillingUnit:
          accountType === 'provider' ? providerForm.primaryBillingUnit : undefined,
        specialties:
          accountType === 'provider' ? (providerForm.specialties ?? []) : [],
        languages:
          accountType === 'provider' ? (providerForm.languages ?? []) : [],
        additionalServices: mappedExtraServices,
        bio: accountType === 'provider' ? providerForm.bio : undefined,
        yearsExperience: providerNumbers?.yearsExperience ?? null,
        minPrice: providerNumbers?.minPrice ?? null,
        maxPrice: providerNumbers?.maxPrice ?? null,
        serviceAreas:
          accountType === 'provider' ? providerForm.serviceAreas : [],
        avatarDataUrl,
        avatarMimeType:
          accountType === 'provider' ? (avatar?.upload.mimeType ?? null) : null,
        avatarSizeBytes:
          accountType === 'provider' ? (avatar?.upload.sizeBytes ?? null) : null,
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

      if (!outcome.requiresEmailConfirmation && outcome.session && outcome.user) {
        setVerifiedUserId(outcome.user.id);
        await runFinalization(
          outcome.user.id,
          outcome.user.email ?? normalizedEmail,
          false,
        );
        return;
      }

      setResendCooldown(60);
      setStep('verify_email');
    } finally {
      setIsLoading(false);
      submitLockRef.current = false;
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
      if (accountType === 'provider') {
        const idx = PROVIDER_STEPS.findIndex((s) => s.id === profileSubStep);
        if (idx > 0) {
          setProfileSubStep(PROVIDER_STEPS[idx - 1].id);
          return;
        }
      }
      setStep('account_type');
      return;
    }
    if (step === 'verify_email') {
      setProfileSubStep(accountType === 'provider' ? 'preview' : 'personal');
      setStep('details');
      return;
    }
    if (step === 'finalizing' && !verifiedUserId) {
      setStep('verify_email');
    }
  };

  const progressSteps =
    accountType === 'provider'
      ? [
          'language',
          'account_type',
          'personal',
          'identity',
          'services',
          'zone',
          'preview',
          'verify_email',
          'finalizing',
        ]
      : ['language', 'account_type', 'personal', 'verify_email', 'finalizing'];

  const activeProgressKey = step === 'details' ? profileSubStep : step;
  const activeProgressIndex = Math.max(0, progressSteps.indexOf(activeProgressKey));
  const progressPercent = Math.round(((activeProgressIndex + 1) / progressSteps.length) * 100);

  return (
    <main className="relative z-10 mx-auto flex min-h-dvh w-full max-w-[520px] flex-col bg-[#FFFFFF] dark:bg-[#151515] font-['Manrope',sans-serif]">
      {/* En-tête minimal : flèche retour seule + barre de progression fine */}
      <div className="sticky top-0 z-20 bg-[#FFFFFF] dark:bg-[#151515]">
        <div className="flex min-h-[52px] items-center justify-between px-2">
          {step !== 'finalizing' || !verifiedUserId ? (
            <button
              type="button"
              onClick={handleBackNavigation}
              aria-label={copy.backLabel}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-[#151515] dark:text-[#FFFFFF] transition-colors hover:bg-[#F5F5F7] dark:hover:bg-[#222224] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
            >
              <ArrowLeft className="h-[22px] w-[22px] rtl:rotate-180" aria-hidden="true" />
            </button>
          ) : (
            <div className="h-11 w-11" />
          )}

          <div className="flex items-center gap-2" aria-label="SUNGA">
            <SungaBrandMark sizePx={28} roundedClass="rounded-lg" />
            <span className="text-[15px] font-bold tracking-[0.14em] text-[#151515] dark:text-[#FFFFFF]">
              SUNGA
            </span>
          </div>

          <div className="h-11 w-11" aria-hidden="true" />
        </div>

        <div
          aria-hidden="true"
          className="h-[3px] w-full bg-[#ECECEC] dark:bg-[#2E2E30]"
        >
          <div
            className="h-full bg-[#FF7A00] transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Contenu des étapes */}
      <div className="flex flex-1 flex-col px-4 pt-6 pb-8">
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
              if (accountType) {
                setProfileSubStep('personal');
                setStep('details');
              }
            }}
          />
        ) : null}

        {/* Étape 3A : Formulaire Client rapide (1 seul écran) */}
        {step === 'details' && accountType === 'client' ? (
          <WebClientRegistrationForm
            copy={copy}
            value={clientForm}
            isLoading={isLoading}
            noticeMessage={noticeMessage}
            onChangeValue={setClientForm}
            onSubmit={(normalizedEmail) => {
              setClientForm((prev) => ({ ...prev, email: normalizedEmail }));
              void handleSignUpAndSendConfirmationLink(
                normalizedEmail,
                clientForm.password,
              );
            }}
          />
        ) : null}

        {/* Étape 3B : Formulaire Prestataire (5 étapes) */}
        {step === 'details' && accountType === 'provider' ? (
          <WebProviderRegistrationForm
            subStep={profileSubStep}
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
            onGoToSubStep={(nextStep) => {
              setProfileSubStep(nextStep);
              if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onNextSubStep={() => {
              setProfileSubStep((curr) => {
                const idx = PROVIDER_STEPS.findIndex((s) => s.id === curr);
                return PROVIDER_STEPS[Math.min(PROVIDER_STEPS.length - 1, idx + 1)].id;
              });
              if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onSubmit={({
              normalizedEmail,
              phoneE164,
              yearsExperience,
              minPrice,
              maxPrice,
            }) => {
              setProviderForm((prev) => ({ ...prev, email: normalizedEmail }));
              const nums = { phoneE164, yearsExperience, minPrice, maxPrice };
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
              setProfileSubStep('personal');
              setStep('details');
              setVerifyStatusMessage(null);
              setVerifyErrorMessage(null);
            }}
            onNavigateToLogin={() => onNavigateToLogin(pendingEmail)}
          />
        ) : null}

        {/* Étape 5 : Finalisation et reprise idempotente en cas d'erreur */}
        {step === 'finalizing' ? (
          <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
            {!finalizationError ? (
              <SungaLoader variant="screen" label={copy.finalizingTitle} />
            ) : (
              <div className="flex w-full flex-1 flex-col pt-6">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[#FEF2F2] text-[#C62828]">
                  <AlertCircle className="h-7 w-7" aria-hidden="true" />
                </div>
                <h2 className="text-[24px] font-bold text-[#151515] dark:text-[#FFFFFF]">
                  Finalisation interrompue
                </h2>
                <p className="mt-2 text-[15px] leading-6 text-[#6E6E6E] dark:text-[#9CA3AF]">
                  {finalizationError.message}
                </p>
                <p className="mt-2 text-[13px] text-[#8E8E93] dark:text-[#9CA3AF]">
                  Votre e-mail est déjà confirmé et votre session reste active :
                  aucun deuxième compte ne sera créé.
                </p>

                <div className="mt-auto space-y-3 pt-10">
                  <WebPrimaryButton
                    type="button"
                    label={copy.retryFinalizationButton}
                    disabled={!verifiedUserId}
                    loading={isLoading}
                    loadingLabel="Reprise..."
                    onClick={() => {
                      if (verifiedUserId) {
                        void runFinalization(verifiedUserId, pendingEmail, false);
                      }
                    }}
                  />

                  {finalizationError.stage === 'avatar' ? (
                    <button
                      type="button"
                      disabled={isLoading || !verifiedUserId}
                      onClick={() => {
                        if (verifiedUserId) {
                          void runFinalization(verifiedUserId, pendingEmail, true);
                        }
                      }}
                      className="flex min-h-[48px] w-full cursor-pointer items-center justify-center text-[15px] font-semibold text-[#6E6E6E] dark:text-[#9CA3AF] hover:text-[#151515] dark:hover:text-[#FFFFFF]"
                    >
                      {copy.continueWithoutPhotoButton}
                    </button>
                  ) : null}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </main>
  );
};
