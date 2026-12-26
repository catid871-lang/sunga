import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { KINSHASA_COMMUNES } from '../data/kinshasaCommunes';
import { useSungaI18n } from '../i18n';
import { getRegisterFlowCopy } from '../i18n/registerLocales';
import {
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
  ClientRegisterValidationErrors,
  isClientRegisterSubmittable,
  isProviderRegisterSubmittable,
  isRegistrationLanguageCode,
  PASSWORD_MIN_LENGTH,
  PROVIDER_BIO_MAX_LENGTH,
  ProviderRegisterFormInput,
  ProviderRegisterValidationErrors,
  REGISTRATION_LANGUAGES,
  RegistrationLanguageCode,
  validateClientRegisterFields,
  validateProviderRegisterFields,
} from '../utils/authValidation';
import { AuthInput, SelectOptionItem } from './components/AuthInput';
import { BackgroundEffects } from './components/BackgroundEffects';
import { BrandHeader } from './components/BrandHeader';
import { GlassCard } from './components/GlassCard';
import { PrimaryButton } from './components/PrimaryButton';
import { SUNGA_COLORS, SUNGA_SURFACES } from './theme/colors';
import { SUNGA_FONTS, SUNGA_TYPOGRAPHY } from './theme/typography';

export interface NativeRegisterSuccessSeed {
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

export interface RegisterScreenProps {
  onNavigateToLogin?: () => void;
  onRegisterSuccess?: (seed: NativeRegisterSuccessSeed) => void;
}

type RegisterStep = 'language' | 'account_type' | 'details' | 'verify_email' | 'finalizing';
const STEP_ORDER: readonly RegisterStep[] = [
  'language',
  'account_type',
  'details',
  'verify_email',
  'finalizing',
];

export const RegisterScreen: React.FC<RegisterScreenProps> = ({
  onNavigateToLogin,
  onRegisterSuccess,
}) => {
  const { language, setLanguage } = useSungaI18n();
  const { height, width } = useWindowDimensions();
  const isCompactScreen = height < 680 || width < 360;

  const lastNameRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);

  const [step, setStep] = useState<RegisterStep>('language');
  const [preferredLanguage, setPreferredLanguage] =
    useState<RegistrationLanguageCode>(() =>
      isRegistrationLanguageCode(language) ? language : 'fr',
    );
  const [accountType, setAccountType] = useState<AccountType | null>(null);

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
  const [clientErrors, setClientErrors] = useState<ClientRegisterValidationErrors>(
    {},
  );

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
  const [providerErrors, setProviderErrors] =
    useState<ProviderRegisterValidationErrors>({});
  const [parsedProviderNumbers, setParsedProviderNumbers] = useState<{
    yearsExperience: number | null;
    minPrice: number | null;
    maxPrice: number | null;
  }>({
    yearsExperience: null,
    minPrice: null,
    maxPrice: null,
  });

  const [categories, setCategories] = useState<readonly SupabaseCategoryOption[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);

  const [legalDocVisible, setLegalDocVisible] = useState<'terms' | 'privacy' | null>(
    null,
  );

  const [pendingEmail, setPendingEmail] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [verifyStatusMessage, setVerifyStatusMessage] = useState<string | null>(null);
  const [verifyErrorMessage, setVerifyErrorMessage] = useState<string | null>(null);

  const [verifiedUserId, setVerifiedUserId] = useState<string | null>(null);
  const [finalizationError, setFinalizationError] =
    useState<RegistrationFailureStage | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const copy = useMemo(() => getRegisterFlowCopy(preferredLanguage), [preferredLanguage]);

  const communeOptions = useMemo<readonly SelectOptionItem[]>(
    () =>
      KINSHASA_COMMUNES.map((item) => ({
        id: item.id,
        label: item.name,
        subtitle: item.city,
      })),
    [],
  );

  const categoryOptions = useMemo<readonly SelectOptionItem[]>(
    () =>
      categories.map((cat) => ({
        id: cat.id,
        label: cat.name,
        subtitle: cat.description ?? undefined,
      })),
    [categories],
  );

  const selectedCategoryName =
    categories.find((c) => c.id === providerForm.categoryId)?.name ?? '';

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
    const timer = setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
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

  const persistDraftSafely = async (
    normalizedEmail: string,
    numbersOverride?: {
      yearsExperience: number | null;
      minPrice: number | null;
      maxPrice: number | null;
    },
  ) => {
    const selectedCategory =
      accountType === 'provider'
        ? categories.find((c) => c.id === providerForm.categoryId) ?? null
        : null;
    const nums = numbersOverride ?? parsedProviderNumbers;

    await savePendingRegistrationDraft({
      preferredLanguage,
      accountType: accountType ?? 'client',
      firstName:
        accountType === 'provider'
          ? providerForm.firstName.trim()
          : clientForm.firstName.trim(),
      lastName:
        accountType === 'provider'
          ? providerForm.lastName.trim()
          : clientForm.lastName.trim(),
      email: normalizedEmail,
      commune:
        accountType === 'provider' ? providerForm.commune : clientForm.commune,
      quartier:
        accountType === 'provider'
          ? providerForm.quartier.trim()
          : clientForm.quartier.trim(),
      displayName:
        accountType === 'provider' ? providerForm.displayName.trim() : undefined,
      category: selectedCategory,
      bio: accountType === 'provider' ? providerForm.bio.trim() : undefined,
      yearsExperience: accountType === 'provider' ? nums.yearsExperience : null,
      minPrice: accountType === 'provider' ? nums.minPrice : null,
      maxPrice: accountType === 'provider' ? nums.maxPrice : null,
      serviceAreas: accountType === 'provider' ? providerForm.serviceAreas : [],
      avatarDataUrl: null,
      avatarMimeType: null,
      avatarSizeBytes: null,
      savedAtIso: new Date().toISOString(),
    });
  };

  const signUpAndShowConfirmation = async (
    normalizedEmail: string,
    password: string,
    numbersOverride?: {
      yearsExperience: number | null;
      minPrice: number | null;
      maxPrice: number | null;
    },
  ) => {
    setFeedbackMessage(null);
    setVerifyErrorMessage(null);
    setVerifyStatusMessage(null);
    setIsLoading(true);
    try {
      await persistDraftSafely(normalizedEmail, numbersOverride);

      const outcome = await signUpWithEmailPassword({
        email: normalizedEmail,
        password,
        metadata: buildInformativeMetadata(),
        emailRedirectTo: getAuthCallbackRedirectUrl(),
      });

      if (!outcome.success) {
        setFeedbackMessage(
          outcome.errorMessage ||
            "Impossible de créer votre compte pour le moment. Réessayez.",
        );
        return;
      }

      if (!outcome.requiresEmailConfirmation && outcome.session && outcome.user) {
        setVerifiedUserId(outcome.user.id);
        await runFinalization(
          outcome.user.id,
          outcome.user.email ?? normalizedEmail,
        );
        return;
      }

      setPendingEmail(normalizedEmail);
      setResendCooldown(60);
      setVerifyStatusMessage(
        `Lien de confirmation envoyé à ${normalizedEmail}.`,
      );
      setStep('verify_email');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmitClientDetails = async () => {
    Keyboard.dismiss();
    const check = validateClientRegisterFields(clientForm);
    if (!check.isValid) {
      setClientErrors(check.errors);
      return;
    }
    setClientErrors({});
    setClientForm((prev) => ({ ...prev, email: check.normalizedEmail }));
    await signUpAndShowConfirmation(check.normalizedEmail, clientForm.password);
  };

  const handleSubmitProviderDetails = async () => {
    Keyboard.dismiss();
    const check = validateProviderRegisterFields(providerForm);
    if (!check.isValid) {
      setProviderErrors(check.errors);
      return;
    }
    setProviderErrors({});
    setProviderForm((prev) => ({ ...prev, email: check.normalizedEmail }));
    const nums = {
      yearsExperience: check.parsedYearsExperience,
      minPrice: check.parsedMinPrice,
      maxPrice: check.parsedMaxPrice,
    };
    setParsedProviderNumbers(nums);
    await signUpAndShowConfirmation(
      check.normalizedEmail,
      providerForm.password,
      nums,
    );
  };

  const runFinalization = async (authUserId: string, emailConfirmed: string) => {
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
        avatar: null,
        existingAvatarPath: null,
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
      onRegisterSuccess?.({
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
        avatarPublicUrl: result.avatarPublicUrl ?? null,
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

  const handleResendConfirmation = async () => {
    if (isLoading || resendCooldown > 0 || !pendingEmail) return;

    setIsLoading(true);
    setVerifyStatusMessage(null);
    setVerifyErrorMessage(null);

    try {
      const targetEmail = pendingEmail.trim().toLowerCase();
      const outcome = await resendSignupConfirmationEmail({
        email: targetEmail,
        emailRedirectTo: getAuthCallbackRedirectUrl(),
      });

      if (!outcome.success) {
        setVerifyErrorMessage(
          outcome.errorMessage || "Échec du renvoi de l'e-mail de confirmation.",
        );
        return;
      }

      setResendCooldown(60);
      setVerifyStatusMessage(
        `Un nouvel e-mail de confirmation a été envoyé à ${targetEmail}.`,
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleBackNavigation = () => {
    setFeedbackMessage(null);
    setVerifyErrorMessage(null);
    setVerifyStatusMessage(null);
    if (step === 'language') {
      onNavigateToLogin?.();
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

  const toggleServiceArea = (communeName: string) => {
    setProviderForm((prev) => {
      const exists = prev.serviceAreas.includes(communeName);
      return {
        ...prev,
        serviceAreas: exists
          ? prev.serviceAreas.filter((c) => c !== communeName)
          : [...prev.serviceAreas, communeName],
      };
    });
  };

  const currentStepNumber = STEP_ORDER.indexOf(step) + 1;
  const totalSteps = 5;

  return (
    <View style={styles.root}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={SUNGA_COLORS.primaryBg}
        translucent={false}
      />

      <BackgroundEffects />

      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <KeyboardAvoidingView
          style={styles.keyboardView}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
        >
          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              isCompactScreen && styles.scrollContentCompact,
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            <View style={styles.topNavRow}>
              {step !== 'finalizing' || !verifiedUserId ? (
                <Pressable
                  onPress={handleBackNavigation}
                  style={styles.backButton}
                  hitSlop={8}
                  accessibilityRole="button"
                >
                  <Ionicons name="arrow-back" size={20} color={SUNGA_COLORS.black} />
                  <Text style={styles.backButtonLabel}>
                    {step === 'verify_email' ? copy.editEmailButton : copy.backLabel}
                  </Text>
                </Pressable>
              ) : (
                <View />
              )}

              <Text style={styles.stepLabel}>
                {copy.stepIndicator(currentStepNumber, totalSteps)}
              </Text>
            </View>

            <BrandHeader compact={isCompactScreen} showTagline={false} />

            <GlassCard compact={isCompactScreen}>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${Math.round((currentStepNumber / totalSteps) * 100)}%` },
                  ]}
                />
              </View>

              {/* ÉTAPE 1 : LANGUE */}
              {step === 'language' ? (
                <>
                  <View style={styles.cardHeader}>
                    <Text style={SUNGA_TYPOGRAPHY.title}>{copy.languageTitle}</Text>
                    <Text style={[SUNGA_TYPOGRAPHY.subtitle, styles.subtitle]}>
                      {copy.languageSubtitle}
                    </Text>
                  </View>

                  <View style={styles.languageGrid}>
                    {REGISTRATION_LANGUAGES.map((lang) => {
                      const selected = preferredLanguage === lang.code;
                      return (
                        <Pressable
                          key={lang.code}
                          onPress={() => handleSelectLanguage(lang.code)}
                          style={[
                            styles.languageCard,
                            selected && styles.languageCardSelected,
                          ]}
                          accessibilityRole="radio"
                          accessibilityState={{ selected }}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.languageNative}>{lang.nativeName}</Text>
                            <Text style={styles.languageSub}>{lang.subtitle}</Text>
                          </View>
                          <Ionicons
                            name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                            size={22}
                            color={
                              selected
                                ? SUNGA_COLORS.orangePrimary
                                : SUNGA_COLORS.mediumGray
                            }
                          />
                        </Pressable>
                      );
                    })}
                  </View>

                  <PrimaryButton
                    title={copy.continueLabel}
                    onPress={() => setStep('account_type')}
                    entranceDelayMs={160}
                  />

                  <View style={styles.loginRow}>
                    <Text style={SUNGA_TYPOGRAPHY.footerText}>{copy.loginPrompt} </Text>
                    <Pressable
                      onPress={() => onNavigateToLogin?.()}
                      style={styles.loginTrigger}
                      hitSlop={8}
                    >
                      <Text style={SUNGA_TYPOGRAPHY.link}>{copy.loginAction}</Text>
                    </Pressable>
                  </View>
                </>
              ) : null}

              {/* ÉTAPE 2 : TYPE DE COMPTE */}
              {step === 'account_type' ? (
                <>
                  <View style={styles.cardHeader}>
                    <Text style={SUNGA_TYPOGRAPHY.title}>{copy.accountTypeTitle}</Text>
                    <Text style={[SUNGA_TYPOGRAPHY.subtitle, styles.subtitle]}>
                      {copy.accountTypeSubtitle}
                    </Text>
                  </View>

                  {(
                    [
                      {
                        role: 'client' as const,
                        title: copy.clientCardTitle,
                        desc: copy.clientCardDesc,
                        benefits: copy.clientBenefits,
                        icon: 'person-outline',
                      },
                      {
                        role: 'provider' as const,
                        title: copy.providerCardTitle,
                        desc: copy.providerCardDesc,
                        benefits: copy.providerBenefits,
                        icon: 'construct-outline',
                      },
                    ] as const
                  ).map((item) => {
                    const selected = accountType === item.role;
                    return (
                      <Pressable
                        key={item.role}
                        onPress={() => setAccountType(item.role)}
                        style={[
                          styles.roleCard,
                          selected && styles.roleCardSelected,
                        ]}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                      >
                        <View style={styles.roleHead}>
                          <View
                            style={[
                              styles.roleIconBox,
                              selected && styles.roleIconBoxSelected,
                            ]}
                          >
                            <Ionicons
                              name={item.icon}
                              size={22}
                              color={selected ? SUNGA_COLORS.white : SUNGA_COLORS.black}
                            />
                          </View>
                          <Text style={styles.roleTitle}>{item.title}</Text>
                          <Ionicons
                            name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                            size={22}
                            color={
                              selected
                                ? SUNGA_COLORS.orangePrimary
                                : SUNGA_COLORS.mediumGray
                            }
                          />
                        </View>
                        <Text style={styles.roleDesc}>{item.desc}</Text>
                        <View style={styles.benefitsBox}>
                          {item.benefits.map((b) => (
                            <View key={b} style={styles.benefitRow}>
                              <Ionicons
                                name="checkmark-outline"
                                size={15}
                                color={SUNGA_COLORS.orangePrimary}
                              />
                              <Text style={styles.benefitText}>{b}</Text>
                            </View>
                          ))}
                        </View>
                      </Pressable>
                    );
                  })}

                  <PrimaryButton
                    title={copy.continueLabel}
                    disabled={!accountType}
                    onPress={() => {
                      if (accountType) setStep('details');
                    }}
                    entranceDelayMs={160}
                  />
                </>
              ) : null}

              {/* ÉTAPE 3A : FORMULAIRE CLIENT */}
              {step === 'details' && accountType === 'client' ? (
                <>
                  <View style={styles.cardHeader}>
                    <Text style={SUNGA_TYPOGRAPHY.title}>{copy.clientFormTitle}</Text>
                    <Text style={[SUNGA_TYPOGRAPHY.subtitle, styles.subtitle]}>
                      {copy.clientFormSubtitle}
                    </Text>
                  </View>

                  <AuthInput
                    label="Prénom *"
                    leftIconName="person-outline"
                    value={clientForm.firstName}
                    onChangeText={(text) => {
                      setClientForm((prev) => ({ ...prev, firstName: text }));
                      setClientErrors((prev) => ({ ...prev, firstName: undefined }));
                    }}
                    placeholder="Ex. Grâce"
                    autoCapitalize="words"
                    returnKeyType="next"
                    onSubmitEditing={() => lastNameRef.current?.focus()}
                    error={clientErrors.firstName}
                    entranceDelayMs={80}
                  />

                  <AuthInput
                    inputRef={lastNameRef}
                    label="Nom *"
                    leftIconName="person-outline"
                    value={clientForm.lastName}
                    onChangeText={(text) => {
                      setClientForm((prev) => ({ ...prev, lastName: text }));
                      setClientErrors((prev) => ({ ...prev, lastName: undefined }));
                    }}
                    placeholder="Ex. Kabila"
                    autoCapitalize="words"
                    returnKeyType="next"
                    onSubmitEditing={() => emailRef.current?.focus()}
                    error={clientErrors.lastName}
                    entranceDelayMs={110}
                  />

                  <AuthInput
                    inputRef={emailRef}
                    label="Adresse email *"
                    leftIconName="mail-outline"
                    value={clientForm.email}
                    onChangeText={(text) => {
                      setClientForm((prev) => ({ ...prev, email: text }));
                      setClientErrors((prev) => ({ ...prev, email: undefined }));
                    }}
                    placeholder="exemple@domaine.com"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    error={clientErrors.email}
                    entranceDelayMs={140}
                  />

                  <AuthInput
                    label={`Mot de passe * (${PASSWORD_MIN_LENGTH} car. min.)`}
                    leftIconName="lock-closed-outline"
                    value={clientForm.password}
                    onChangeText={(text) => {
                      setClientForm((prev) => ({ ...prev, password: text }));
                      setClientErrors((prev) => ({
                        ...prev,
                        password: undefined,
                        confirmPassword: undefined,
                      }));
                    }}
                    placeholder="Créez un mot de passe sécurisé"
                    isPassword
                    autoCapitalize="none"
                    autoCorrect={false}
                    error={clientErrors.password}
                    entranceDelayMs={150}
                  />

                  <AuthInput
                    label="Confirmer le mot de passe *"
                    leftIconName="lock-closed-outline"
                    value={clientForm.confirmPassword}
                    onChangeText={(text) => {
                      setClientForm((prev) => ({ ...prev, confirmPassword: text }));
                      setClientErrors((prev) => ({
                        ...prev,
                        confirmPassword: undefined,
                      }));
                    }}
                    placeholder="Retapez votre mot de passe"
                    isPassword
                    autoCapitalize="none"
                    autoCorrect={false}
                    error={clientErrors.confirmPassword}
                    entranceDelayMs={160}
                  />

                  <AuthInput
                    label="Commune à Kinshasa (optionnel)"
                    leftIconName="location-outline"
                    value={clientForm.commune}
                    placeholder="Sélectionnez votre commune"
                    selectOptions={communeOptions}
                    selectModalTitle="Communes de Kinshasa"
                    searchable
                    onSelectOption={(option) =>
                      setClientForm((prev) => ({ ...prev, commune: option.label }))
                    }
                    entranceDelayMs={170}
                  />

                  <AuthInput
                    label="Quartier (optionnel)"
                    leftIconName="map-outline"
                    value={clientForm.quartier}
                    onChangeText={(text) => {
                      setClientForm((prev) => ({ ...prev, quartier: text }));
                      setClientErrors((prev) => ({ ...prev, quartier: undefined }));
                    }}
                    placeholder="Ex. Socimat, Salongo, Matonge..."
                    autoCapitalize="words"
                    error={clientErrors.quartier}
                    entranceDelayMs={200}
                  />

                  <View style={styles.consentWrapper}>
                    <Pressable
                      onPress={() => {
                        setClientForm((prev) => ({
                          ...prev,
                          acceptedTerms: !prev.acceptedTerms,
                        }));
                        setClientErrors((prev) => ({
                          ...prev,
                          acceptedTerms: undefined,
                        }));
                      }}
                      style={styles.consentRow}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: clientForm.acceptedTerms }}
                    >
                      <Ionicons
                        name={clientForm.acceptedTerms ? 'checkbox' : 'square-outline'}
                        size={22}
                        color={
                          clientForm.acceptedTerms
                            ? SUNGA_COLORS.orangePrimary
                            : SUNGA_COLORS.mediumGray
                        }
                      />
                      <Text style={styles.consentText}>
                        J&apos;accepte les conditions d&apos;utilisation et la politique de
                        confidentialité de SUNGA.
                      </Text>
                    </Pressable>
                    <View style={styles.legalLinksRow}>
                      <Pressable onPress={() => setLegalDocVisible('terms')}>
                        <Text style={styles.consentLink}>
                          Lire les conditions d&apos;utilisation
                        </Text>
                      </Pressable>
                      <Pressable onPress={() => setLegalDocVisible('privacy')}>
                        <Text style={styles.consentLink}>
                          Lire la politique de confidentialité
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                  {clientErrors.acceptedTerms ? (
                    <Text style={styles.fieldErr}>{clientErrors.acceptedTerms}</Text>
                  ) : null}

                  {feedbackMessage ? (
                    <View style={styles.noticeBanner}>
                      <Ionicons
                        name="information-circle-outline"
                        size={20}
                        color={SUNGA_COLORS.orangePrimary}
                      />
                      <Text style={[SUNGA_TYPOGRAPHY.noticeText, styles.noticeText]}>
                        {feedbackMessage}
                      </Text>
                    </View>
                  ) : null}

                  <PrimaryButton
                    title={copy.clientSubmitLabel}
                    disabled={!isClientRegisterSubmittable(clientForm)}
                    loading={isLoading}
                    onPress={() => void handleSubmitClientDetails()}
                    entranceDelayMs={220}
                  />
                </>
              ) : null}

              {/* ÉTAPE 3B : FORMULAIRE PRESTATAIRE */}
              {step === 'details' && accountType === 'provider' ? (
                <>
                  <View style={styles.cardHeader}>
                    <Text style={SUNGA_TYPOGRAPHY.title}>{copy.providerFormTitle}</Text>
                    <Text style={[SUNGA_TYPOGRAPHY.subtitle, styles.subtitle]}>
                      {copy.providerFormSubtitle}
                    </Text>
                  </View>

                  <AuthInput
                    label="Prénom *"
                    leftIconName="person-outline"
                    value={providerForm.firstName}
                    onChangeText={(text) => {
                      setProviderForm((prev) => ({ ...prev, firstName: text }));
                      setProviderErrors((prev) => ({ ...prev, firstName: undefined }));
                    }}
                    placeholder="Ex. Patrick"
                    autoCapitalize="words"
                    error={providerErrors.firstName}
                    entranceDelayMs={60}
                  />

                  <AuthInput
                    label="Nom *"
                    leftIconName="person-outline"
                    value={providerForm.lastName}
                    onChangeText={(text) => {
                      setProviderForm((prev) => ({ ...prev, lastName: text }));
                      setProviderErrors((prev) => ({ ...prev, lastName: undefined }));
                    }}
                    placeholder="Ex. Nzuzi"
                    autoCapitalize="words"
                    error={providerErrors.lastName}
                    entranceDelayMs={80}
                  />

                  <AuthInput
                    label="Nom professionnel / d'affichage *"
                    leftIconName="briefcase-outline"
                    value={providerForm.displayName}
                    onChangeText={(text) => {
                      setProviderForm((prev) => ({ ...prev, displayName: text }));
                      setProviderErrors((prev) => ({ ...prev, displayName: undefined }));
                    }}
                    placeholder="Ex. Atelier Nzuzi Électricité"
                    autoCapitalize="words"
                    error={providerErrors.displayName}
                    entranceDelayMs={100}
                  />

                  <AuthInput
                    label="Adresse email *"
                    leftIconName="mail-outline"
                    value={providerForm.email}
                    onChangeText={(text) => {
                      setProviderForm((prev) => ({ ...prev, email: text }));
                      setProviderErrors((prev) => ({ ...prev, email: undefined }));
                    }}
                    placeholder="exemple@domaine.com"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    error={providerErrors.email}
                    entranceDelayMs={120}
                  />

                  <AuthInput
                    label={`Mot de passe * (${PASSWORD_MIN_LENGTH} car. min.)`}
                    leftIconName="lock-closed-outline"
                    value={providerForm.password}
                    onChangeText={(text) => {
                      setProviderForm((prev) => ({ ...prev, password: text }));
                      setProviderErrors((prev) => ({
                        ...prev,
                        password: undefined,
                        confirmPassword: undefined,
                      }));
                    }}
                    placeholder="Créez un mot de passe sécurisé"
                    isPassword
                    autoCapitalize="none"
                    autoCorrect={false}
                    error={providerErrors.password}
                    entranceDelayMs={125}
                  />

                  <AuthInput
                    label="Confirmer le mot de passe *"
                    leftIconName="lock-closed-outline"
                    value={providerForm.confirmPassword}
                    onChangeText={(text) => {
                      setProviderForm((prev) => ({
                        ...prev,
                        confirmPassword: text,
                      }));
                      setProviderErrors((prev) => ({
                        ...prev,
                        confirmPassword: undefined,
                      }));
                    }}
                    placeholder="Retapez votre mot de passe"
                    isPassword
                    autoCapitalize="none"
                    autoCorrect={false}
                    error={providerErrors.confirmPassword}
                    entranceDelayMs={130}
                  />

                  {categoriesLoading ? (
                    <View style={styles.catNotice}>
                      <ActivityIndicator color={SUNGA_COLORS.orangePrimary} />
                      <Text style={styles.catNoticeText}>
                        Chargement des catégories Supabase...
                      </Text>
                    </View>
                  ) : categoriesError ? (
                    <View style={styles.catErrorBox}>
                      <Text style={styles.catErrorText}>{categoriesError}</Text>
                      <Pressable
                        onPress={() => void loadCategoriesFromSupabase()}
                        style={styles.retryCatBtn}
                      >
                        <Text style={styles.retryCatBtnText}>
                          Réessayer le chargement
                        </Text>
                      </Pressable>
                    </View>
                  ) : (
                    <AuthInput
                      label="Catégorie professionnelle *"
                      leftIconName="grid-outline"
                      value={selectedCategoryName}
                      placeholder="Sélectionnez votre métier"
                      selectOptions={categoryOptions}
                      selectModalTitle="Catégories disponibles"
                      searchable
                      onSelectOption={(option) => {
                        setProviderForm((prev) => ({ ...prev, categoryId: option.id }));
                        setProviderErrors((prev) => ({ ...prev, categoryId: undefined }));
                      }}
                      error={providerErrors.categoryId}
                      entranceDelayMs={140}
                    />
                  )}

                  <AuthInput
                    label={`Présentation / bio (optionnel · max ${PROVIDER_BIO_MAX_LENGTH} car.)`}
                    leftIconName="document-text-outline"
                    value={providerForm.bio}
                    onChangeText={(text) => {
                      setProviderForm((prev) => ({ ...prev, bio: text }));
                      setProviderErrors((prev) => ({ ...prev, bio: undefined }));
                    }}
                    placeholder="Décrivez votre savoir-faire..."
                    multiline
                    maxLength={PROVIDER_BIO_MAX_LENGTH}
                    error={providerErrors.bio}
                    entranceDelayMs={160}
                  />

                  <AuthInput
                    label="Années d'expérience (optionnel)"
                    leftIconName="time-outline"
                    value={providerForm.yearsExperience}
                    onChangeText={(text) => {
                      setProviderForm((prev) => ({
                        ...prev,
                        yearsExperience: text.replace(/\D/g, '').slice(0, 2),
                      }));
                      setProviderErrors((prev) => ({
                        ...prev,
                        yearsExperience: undefined,
                      }));
                    }}
                    placeholder="Ex. 5"
                    keyboardType="number-pad"
                    error={providerErrors.yearsExperience}
                    entranceDelayMs={180}
                  />

                  <AuthInput
                    label="Commune principale à Kinshasa *"
                    leftIconName="location-outline"
                    value={providerForm.commune}
                    placeholder="Sélectionnez votre commune"
                    selectOptions={communeOptions}
                    selectModalTitle="Communes de Kinshasa"
                    searchable
                    onSelectOption={(option) => {
                      setProviderForm((prev) => ({ ...prev, commune: option.label }));
                      setProviderErrors((prev) => ({ ...prev, commune: undefined }));
                    }}
                    error={providerErrors.commune}
                    entranceDelayMs={200}
                  />

                  <AuthInput
                    label="Quartier *"
                    leftIconName="map-outline"
                    value={providerForm.quartier}
                    onChangeText={(text) => {
                      setProviderForm((prev) => ({ ...prev, quartier: text }));
                      setProviderErrors((prev) => ({ ...prev, quartier: undefined }));
                    }}
                    placeholder="Ex. Socimat, Salongo..."
                    autoCapitalize="words"
                    error={providerErrors.quartier}
                    entranceDelayMs={220}
                  />

                  <AuthInput
                    label="Prix indicatif minimum (CDF · optionnel)"
                    leftIconName="cash-outline"
                    value={providerForm.minPrice}
                    onChangeText={(text) => {
                      setProviderForm((prev) => ({
                        ...prev,
                        minPrice: text.replace(/\D/g, ''),
                      }));
                      setProviderErrors((prev) => ({ ...prev, minPrice: undefined }));
                    }}
                    placeholder="Ex. 15000"
                    keyboardType="number-pad"
                    error={providerErrors.minPrice}
                    entranceDelayMs={240}
                  />

                  <AuthInput
                    label="Prix indicatif maximum (CDF · optionnel)"
                    leftIconName="cash-outline"
                    value={providerForm.maxPrice}
                    onChangeText={(text) => {
                      setProviderForm((prev) => ({
                        ...prev,
                        maxPrice: text.replace(/\D/g, ''),
                      }));
                      setProviderErrors((prev) => ({ ...prev, maxPrice: undefined }));
                    }}
                    placeholder="Ex. 50000"
                    keyboardType="number-pad"
                    error={providerErrors.maxPrice}
                    entranceDelayMs={260}
                  />

                  <Text style={styles.zoneTitle}>
                    Zones d&apos;intervention à Kinshasa (optionnel)
                  </Text>
                  <View style={styles.zonesGrid}>
                    {KINSHASA_COMMUNES.map((item) => {
                      const active = providerForm.serviceAreas.includes(item.name);
                      return (
                        <Pressable
                          key={item.id}
                          onPress={() => toggleServiceArea(item.name)}
                          style={[
                            styles.zoneChip,
                            active && styles.zoneChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.zoneChipText,
                              active && styles.zoneChipTextActive,
                            ]}
                          >
                            {item.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={styles.reassuranceBox}>
                    <Ionicons
                      name="shield-checkmark-outline"
                      size={18}
                      color={SUNGA_COLORS.orangePrimary}
                    />
                    <Text style={styles.reassuranceText}>
                      {copy.providerVerificationReassurance}
                    </Text>
                  </View>

                  <View style={styles.consentWrapper}>
                    <Pressable
                      onPress={() => {
                        setProviderForm((prev) => ({
                          ...prev,
                          acceptedTerms: !prev.acceptedTerms,
                        }));
                        setProviderErrors((prev) => ({
                          ...prev,
                          acceptedTerms: undefined,
                        }));
                      }}
                      style={styles.consentRow}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: providerForm.acceptedTerms }}
                    >
                      <Ionicons
                        name={providerForm.acceptedTerms ? 'checkbox' : 'square-outline'}
                        size={22}
                        color={
                          providerForm.acceptedTerms
                            ? SUNGA_COLORS.orangePrimary
                            : SUNGA_COLORS.mediumGray
                        }
                      />
                      <Text style={styles.consentText}>
                        J&apos;accepte les conditions d&apos;utilisation et la politique de
                        confidentialité de SUNGA.
                      </Text>
                    </Pressable>
                    <View style={styles.legalLinksRow}>
                      <Pressable onPress={() => setLegalDocVisible('terms')}>
                        <Text style={styles.consentLink}>
                          Lire les conditions d&apos;utilisation
                        </Text>
                      </Pressable>
                      <Pressable onPress={() => setLegalDocVisible('privacy')}>
                        <Text style={styles.consentLink}>
                          Lire la politique de confidentialité
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                  {providerErrors.acceptedTerms ? (
                    <Text style={styles.fieldErr}>{providerErrors.acceptedTerms}</Text>
                  ) : null}

                  {feedbackMessage ? (
                    <View style={styles.noticeBanner}>
                      <Ionicons
                        name="information-circle-outline"
                        size={20}
                        color={SUNGA_COLORS.orangePrimary}
                      />
                      <Text style={[SUNGA_TYPOGRAPHY.noticeText, styles.noticeText]}>
                        {feedbackMessage}
                      </Text>
                    </View>
                  ) : null}

                  <PrimaryButton
                    title={copy.providerSubmitLabel}
                    disabled={!isProviderRegisterSubmittable(providerForm)}
                    loading={isLoading}
                    onPress={() => void handleSubmitProviderDetails()}
                    entranceDelayMs={280}
                  />
                </>
              ) : null}

              {/* ÉTAPE 4 : VÉRIFICATION PAR LIEN E-MAIL */}
              {step === 'verify_email' ? (
                <>
                  <View style={styles.cardHeader}>
                    <Ionicons
                      name="mail-unread-outline"
                      size={44}
                      color={SUNGA_COLORS.orangePrimary}
                      style={{ marginBottom: 10 }}
                    />
                    <Text style={SUNGA_TYPOGRAPHY.title}>
                      {copy.verifyEmailTitle}
                    </Text>
                    <Text style={[SUNGA_TYPOGRAPHY.subtitle, styles.subtitle]}>
                      {copy.verifyEmailSubtitle}
                    </Text>
                  </View>

                  <View style={styles.emailBadge}>
                    <Text style={styles.emailBadgeText}>{pendingEmail}</Text>
                  </View>

                  <Text style={styles.spamHint}>
                    Pensez également à vérifier votre dossier courrier indésirable (spam)
                    si l&apos;e-mail tarde à arriver.
                  </Text>

                  {verifyStatusMessage ? (
                    <View style={styles.noticeBanner} accessibilityLiveRegion="polite">
                      <Ionicons
                        name="checkmark-circle-outline"
                        size={20}
                        color={SUNGA_COLORS.orangePrimary}
                      />
                      <Text style={[SUNGA_TYPOGRAPHY.noticeText, styles.noticeText]}>
                        {verifyStatusMessage}
                      </Text>
                    </View>
                  ) : null}

                  {verifyErrorMessage ? (
                    <View style={styles.catErrorBox} accessibilityLiveRegion="polite">
                      <Text style={styles.catErrorText}>{verifyErrorMessage}</Text>
                    </View>
                  ) : null}

                  <PrimaryButton
                    title={
                      resendCooldown > 0
                        ? `${copy.resendEmailButton} (${resendCooldown} s)`
                        : copy.resendEmailButton
                    }
                    onPress={() => void handleResendConfirmation()}
                    disabled={resendCooldown > 0 || isLoading}
                    loading={isLoading}
                    entranceDelayMs={180}
                  />

                  <Pressable
                    disabled={isLoading}
                    onPress={() => setStep('details')}
                    style={styles.resendBtn}
                  >
                    <Text style={SUNGA_TYPOGRAPHY.link}>{copy.editEmailButton}</Text>
                  </Pressable>

                  <View style={styles.loginRow}>
                    <Text style={SUNGA_TYPOGRAPHY.footerText}>
                      Adresse déjà confirmée ?{' '}
                    </Text>
                    <Pressable
                      onPress={() => onNavigateToLogin?.()}
                      style={styles.loginTrigger}
                      hitSlop={8}
                    >
                      <Text style={SUNGA_TYPOGRAPHY.link}>{copy.loginAction}</Text>
                    </Pressable>
                  </View>
                </>
              ) : null}

              {/* ÉTAPE 5 : FINALISATION & REPRISE IDEMPOTENTE */}
              {step === 'finalizing' ? (
                <View style={styles.finalizingBox}>
                  {!finalizationError ? (
                    <>
                      <ActivityIndicator
                        size="large"
                        color={SUNGA_COLORS.orangePrimary}
                      />
                      <Text style={[SUNGA_TYPOGRAPHY.title, { marginTop: 14 }]}>
                        {copy.finalizingTitle}
                      </Text>
                      <Text style={[SUNGA_TYPOGRAPHY.subtitle, styles.subtitle]}>
                        {copy.finalizingSubtitle}
                      </Text>
                    </>
                  ) : (
                    <>
                      <Ionicons
                        name="alert-circle-outline"
                        size={40}
                        color={SUNGA_SURFACES.errorText}
                      />
                      <Text style={[SUNGA_TYPOGRAPHY.title, { marginTop: 10 }]}>
                        Finalisation interrompue
                      </Text>
                      <Text style={[SUNGA_TYPOGRAPHY.subtitle, styles.subtitle]}>
                        {finalizationError.message}
                      </Text>
                      <PrimaryButton
                        title={copy.retryFinalizationButton}
                        loading={isLoading}
                        onPress={() => {
                          if (verifiedUserId) {
                            void runFinalization(verifiedUserId, pendingEmail);
                          }
                        }}
                      />
                    </>
                  )}
                </View>
              ) : null}
            </GlassCard>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>

      <Modal
        visible={legalDocVisible !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setLegalDocVisible(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {legalDocVisible === 'terms'
                ? "Conditions d'utilisation SUNGA"
                : 'Politique de confidentialité SUNGA'}
            </Text>
            <ScrollView style={{ maxHeight: 280 }}>
              <Text style={styles.modalBody}>
                {legalDocVisible === 'terms'
                  ? "SUNGA met en relation les particuliers et prestataires à Kinshasa. Les profils prestataires sont actifs dès l'inscription ; le badge bleu de vérification reste facultatif et attribué uniquement après examen des justificatifs."
                  : 'Votre adresse email et votre mot de passe servent à votre authentification sécurisée par lien de confirmation Supabase Auth. Vos données de profil et photos sont protégées par les règles RLS Supabase.'}
              </Text>
            </ScrollView>
            <Pressable
              onPress={() => setLegalDocVisible(null)}
              style={styles.modalCloseBtn}
            >
              <Text style={styles.modalCloseText}>Fermer</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: SUNGA_COLORS.primaryBg },
  safeArea: { flex: 1 },
  keyboardView: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
  },
  scrollContentCompact: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24,
  },
  topNavRow: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.cardBg,
  },
  backButtonLabel: {
    ...SUNGA_TYPOGRAPHY.label,
    fontSize: 15,
    color: SUNGA_COLORS.black,
  },
  stepLabel: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 13,
    color: SUNGA_COLORS.mediumGray,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: SUNGA_COLORS.lightGray,
    overflow: 'hidden',
    marginBottom: 18,
  },
  progressFill: {
    height: '100%',
    backgroundColor: SUNGA_COLORS.orangePrimary,
    borderRadius: 3,
  },
  cardHeader: { marginBottom: 20, alignItems: 'center' },
  subtitle: { marginTop: 8, maxWidth: 340, textAlign: 'center' },
  languageGrid: { gap: 10, marginBottom: 20 },
  languageCard: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.white,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  languageCardSelected: {
    borderColor: SUNGA_COLORS.orangePrimary,
    backgroundColor: SUNGA_SURFACES.cardSelectedBackground,
  },
  languageNative: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 16,
    color: SUNGA_COLORS.black,
  },
  languageSub: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    color: SUNGA_COLORS.mediumGray,
  },
  roleCard: {
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.white,
    padding: 15,
    marginBottom: 14,
  },
  roleCardSelected: {
    borderColor: SUNGA_COLORS.orangePrimary,
    backgroundColor: SUNGA_SURFACES.cardSelectedBackground,
  },
  roleHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  roleIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: SUNGA_COLORS.lightGray,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleIconBoxSelected: {
    backgroundColor: SUNGA_COLORS.orangePrimary,
  },
  roleTitle: {
    flex: 1,
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 17,
    color: SUNGA_COLORS.black,
  },
  roleDesc: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 14,
    lineHeight: 20,
    color: SUNGA_SURFACES.textSecondary,
    marginBottom: 8,
  },
  benefitsBox: { gap: 4 },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  benefitText: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    color: SUNGA_COLORS.black,
  },
  catNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.lightGray,
    padding: 14,
    marginBottom: 16,
  },
  catNoticeText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 14,
    color: SUNGA_COLORS.black,
  },
  catErrorBox: {
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: SUNGA_SURFACES.errorBorder,
    backgroundColor: SUNGA_SURFACES.errorBg,
    padding: 14,
    marginBottom: 16,
  },
  catErrorText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 14,
    color: SUNGA_SURFACES.errorText,
    marginBottom: 10,
  },
  retryCatBtn: {
    alignSelf: 'flex-start',
    borderRadius: 10,
    backgroundColor: SUNGA_COLORS.orangePrimary,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  retryCatBtnText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 13,
    color: SUNGA_COLORS.white,
  },
  zoneTitle: {
    ...SUNGA_TYPOGRAPHY.label,
    marginBottom: 8,
  },
  zonesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  zoneChip: {
    minHeight: 36,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.white,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  zoneChipActive: {
    borderColor: SUNGA_COLORS.orangePrimary,
    backgroundColor: SUNGA_COLORS.orangePrimary,
  },
  zoneChipText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 13,
    color: SUNGA_COLORS.black,
  },
  zoneChipTextActive: {
    color: SUNGA_COLORS.white,
    fontFamily: SUNGA_FONTS.bold,
  },
  reassuranceBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.lightGray,
    padding: 12,
    marginBottom: 14,
  },
  reassuranceText: {
    flex: 1,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    lineHeight: 19,
    color: SUNGA_SURFACES.textSecondary,
  },
  consentWrapper: {
    marginBottom: 14,
    gap: 8,
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  legalLinksRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    paddingLeft: 32,
  },
  consentText: {
    flex: 1,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 14,
    lineHeight: 20,
    color: SUNGA_COLORS.black,
  },
  consentLink: {
    fontFamily: SUNGA_FONTS.bold,
    color: SUNGA_COLORS.orangePrimary,
    textDecorationLine: 'underline',
  },
  fieldErr: {
    ...SUNGA_TYPOGRAPHY.errorText,
    marginBottom: 12,
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: SUNGA_SURFACES.infoSurface,
    borderWidth: 1.5,
    borderColor: SUNGA_SURFACES.infoBorder,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 16,
  },
  noticeText: { flex: 1 },
  emailBadge: {
    alignSelf: 'center',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.lightGray,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginBottom: 10,
  },
  emailBadgeText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    color: SUNGA_COLORS.black,
  },
  spamHint: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    lineHeight: 19,
    color: SUNGA_COLORS.mediumGray,
    textAlign: 'center',
    marginBottom: 16,
  },
  resendBtn: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
  },
  loginRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 18,
  },
  loginTrigger: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  finalizingBox: {
    paddingVertical: 20,
    alignItems: 'center',
    gap: 12,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 20,
    backgroundColor: SUNGA_COLORS.white,
    padding: 20,
    gap: 14,
  },
  modalTitle: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 18,
    color: SUNGA_COLORS.black,
  },
  modalBody: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 15,
    lineHeight: 22,
    color: SUNGA_SURFACES.textSecondary,
  },
  modalCloseBtn: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: SUNGA_COLORS.orangePrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    color: SUNGA_COLORS.white,
  },
});

export default RegisterScreen;
