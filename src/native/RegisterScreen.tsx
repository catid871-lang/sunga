import React, { useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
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
import { CountryDialCode, DEFAULT_COUNTRY_CODE } from '../data/countryCodes';
import { KINSHASA_COMMUNES } from '../data/kinshasaCommunes';
import {
  AccountType,
  executeIsolatedRegister,
  formatPhoneDisplay,
  isRegisterFormSubmittable,
  RegisterFormInput,
  RegisterValidationErrors,
  sanitizePhoneDigits,
  validateRegisterFields,
} from '../utils/authValidation';
import { AccountTypeSelector } from './components/AccountTypeSelector';
import { AuthInput, SelectOptionItem } from './components/AuthInput';
import { BackgroundEffects } from './components/BackgroundEffects';
import { BrandHeader } from './components/BrandHeader';
import { GlassCard } from './components/GlassCard';
import { PrimaryButton } from './components/PrimaryButton';
import { SUNGA_COLORS, SUNGA_SURFACES } from './theme/colors';
import { SUNGA_TYPOGRAPHY } from './theme/typography';

export interface RegisterScreenProps {
  /**
   * Callback de retour vers le premier écran de connexion
   * (compatible Expo Router, React Navigation ou navigation personnalisée).
   */
  onNavigateToLogin?: () => void;
  /**
   * Transmet les informations non sensibles saisies pour pré-remplir le profil local.
   */
  onRegisterDemoSuccess?: (seed: {
    accountType: AccountType;
    lastName: string;
    middleName: string;
    firstName: string;
    dialCode: string;
    phoneDigits: string;
    commune: string;
    quartier: string;
  }) => void;
}

/**
 * SUNGA — Deuxième écran : Créer un compte
 * Réutilise la direction artistique, le thème et les composants de LoginScreen.
 * Validation locale uniquement, sans base de données ni backend connecté.
 */
export const RegisterScreen: React.FC<RegisterScreenProps> = ({
  onNavigateToLogin,
  onRegisterDemoSuccess,
}) => {
  const { height, width } = useWindowDimensions();
  const isCompactScreen = height < 680 || width < 360;

  const middleNameRef = useRef<TextInput>(null);
  const firstNameRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const confirmPasswordRef = useRef<TextInput>(null);
  const quartierRef = useRef<TextInput>(null);

  const [accountType, setAccountType] = useState<AccountType | null>(null);
  const [lastName, setLastName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [selectedCountry, setSelectedCountry] = useState<CountryDialCode>(DEFAULT_COUNTRY_CODE);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [commune, setCommune] = useState('');
  const [quartier, setQuartier] = useState('');

  const [errors, setErrors] = useState<RegisterValidationErrors>({});
  const [isLoading, setIsLoading] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const communeOptions = useMemo<readonly SelectOptionItem[]>(
    () =>
      KINSHASA_COMMUNES.map((item) => ({
        id: item.id,
        label: item.name,
        subtitle: item.city,
      })),
    [],
  );

  const formInput: RegisterFormInput = {
    accountType,
    lastName,
    middleName,
    firstName,
    phone,
    password,
    confirmPassword,
    commune,
    quartier,
  };

  const isSubmitEnabled = isRegisterFormSubmittable(formInput);

  const clearFieldError = (field: keyof RegisterValidationErrors) => {
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (feedbackMessage) {
      setFeedbackMessage(null);
    }
  };

  const handleAccountTypeChange = (next: AccountType) => {
    setAccountType(next);
    clearFieldError('accountType');
  };

  const handlePhoneChange = (rawText: string) => {
    setPhone(formatPhoneDisplay(rawText, selectedCountry.maxDigits));
    clearFieldError('phone');
  };

  const handleCountrySelect = (country: CountryDialCode) => {
    setSelectedCountry(country);
    setPhone((prev) => formatPhoneDisplay(prev, country.maxDigits));
    clearFieldError('phone');
  };

  /**
   * Fonction isolée prête pour connecter ultérieurement le véritable
   * service d'inscription SUNGA. Aucun mot de passe n'est stocké localement.
   */
  const handleRegister = async () => {
    Keyboard.dismiss();
    setFeedbackMessage(null);

    const validation = validateRegisterFields(formInput, selectedCountry);
    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setIsLoading(true);

    try {
      const outcome = await executeIsolatedRegister({
        input: formInput,
        country: selectedCountry,
      });

      if (outcome.status === 'validation_error' && outcome.errors) {
        setErrors(outcome.errors);
        return;
      }

      setFeedbackMessage(outcome.message);
      if (accountType) {
        onRegisterDemoSuccess?.({
          accountType,
          lastName: lastName.trim(),
          middleName: middleName.trim(),
          firstName: firstName.trim(),
          dialCode: selectedCountry.dialCode,
          phoneDigits: sanitizePhoneDigits(phone),
          commune,
          quartier: quartier.trim(),
        });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleBackToLogin = () => {
    Keyboard.dismiss();
    onNavigateToLogin?.();
  };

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
            {/* Barre supérieure avec bouton de retour vers la connexion */}
            <View style={styles.topNavRow}>
              <Pressable
                onPress={handleBackToLogin}
                style={styles.backButton}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Retour à la connexion"
              >
                <Ionicons name="arrow-back" size={20} color={SUNGA_COLORS.black} />
                <Text style={styles.backButtonLabel}>Retour</Text>
              </Pressable>
            </View>

            {/* En-tête de marque SUNGA réutilisé */}
            <BrandHeader compact={isCompactScreen} showTagline={false} />

            {/* Carte centrale Glassmorphism */}
            <GlassCard compact={isCompactScreen}>
              <View style={[styles.cardHeader, isCompactScreen && styles.cardHeaderCompact]}>
                <Text style={SUNGA_TYPOGRAPHY.title}>Rejoignez SUNGA</Text>
                <Text style={[SUNGA_TYPOGRAPHY.subtitle, styles.subtitle]}>
                  Créez votre compte et trouvez les bonnes personnes pour vous aider, ou
                  proposez vos services.
                </Text>
              </View>

              {/* Choix du type de compte (aucun sélectionné par défaut) */}
              <AccountTypeSelector
                value={accountType}
                onChange={handleAccountTypeChange}
                error={errors.accountType}
                compact={isCompactScreen}
                entranceDelayMs={310}
              />

              {/* 1. Nom */}
              <AuthInput
                label="Nom"
                leftIconName="person-outline"
                value={lastName}
                onChangeText={(text) => {
                  setLastName(text);
                  clearFieldError('lastName');
                }}
                placeholder="Ex. Kabila"
                autoCapitalize="words"
                returnKeyType="next"
                onSubmitEditing={() => middleNameRef.current?.focus()}
                error={errors.lastName}
                entranceDelayMs={350}
              />

              {/* 2. Postnom */}
              <AuthInput
                inputRef={middleNameRef}
                label="Postnom"
                leftIconName="person-outline"
                value={middleName}
                onChangeText={(text) => {
                  setMiddleName(text);
                  clearFieldError('middleName');
                }}
                placeholder="Votre postnom (optionnel)"
                autoCapitalize="words"
                returnKeyType="next"
                onSubmitEditing={() => firstNameRef.current?.focus()}
                error={errors.middleName}
                entranceDelayMs={380}
              />

              {/* 3. Prénom */}
              <AuthInput
                inputRef={firstNameRef}
                label="Prénom"
                leftIconName="person-outline"
                value={firstName}
                onChangeText={(text) => {
                  setFirstName(text);
                  clearFieldError('firstName');
                }}
                placeholder="Ex. Grâce"
                autoCapitalize="words"
                returnKeyType="next"
                onSubmitEditing={() => phoneRef.current?.focus()}
                error={errors.firstName}
                entranceDelayMs={410}
              />

              {/* 4. Numéro de téléphone */}
              <AuthInput
                inputRef={phoneRef}
                label="Numéro de téléphone"
                leftIconName="call-outline"
                isPhone
                selectedCountry={selectedCountry}
                onSelectCountry={handleCountrySelect}
                value={phone}
                onChangeText={handlePhoneChange}
                placeholder={selectedCountry.placeholder}
                keyboardType="phone-pad"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
                error={errors.phone}
                entranceDelayMs={440}
              />

              {/* 5. Mot de passe */}
              <AuthInput
                inputRef={passwordRef}
                label="Mot de passe"
                leftIconName="lock-closed-outline"
                isPassword
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  clearFieldError('password');
                  if (errors.confirmPassword) {
                    clearFieldError('confirmPassword');
                  }
                }}
                placeholder="Minimum 6 caractères"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                onSubmitEditing={() => confirmPasswordRef.current?.focus()}
                error={errors.password}
                entranceDelayMs={470}
              />

              {/* 6. Confirmer le mot de passe */}
              <AuthInput
                inputRef={confirmPasswordRef}
                label="Confirmer le mot de passe"
                leftIconName="shield-checkmark-outline"
                isPassword
                value={confirmPassword}
                onChangeText={(text) => {
                  setConfirmPassword(text);
                  clearFieldError('confirmPassword');
                }}
                placeholder="Retapez votre mot de passe"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                onSubmitEditing={() => quartierRef.current?.focus()}
                error={errors.confirmPassword}
                entranceDelayMs={500}
              />

              {/* 7. Commune (Kinshasa) */}
              <AuthInput
                label="Commune"
                leftIconName="location-outline"
                value={commune}
                placeholder="Sélectionnez votre commune"
                selectOptions={communeOptions}
                selectModalTitle="Communes de Kinshasa"
                searchable
                onSelectOption={(option) => {
                  setCommune(option.label);
                  clearFieldError('commune');
                }}
                error={errors.commune}
                entranceDelayMs={530}
              />

              {/* 8. Quartier */}
              <AuthInput
                inputRef={quartierRef}
                label="Quartier"
                leftIconName="map-outline"
                value={quartier}
                onChangeText={(text) => {
                  setQuartier(text);
                  clearFieldError('quartier');
                }}
                placeholder="Ex. Socimat, Salongo, Matonge..."
                autoCapitalize="words"
                returnKeyType="done"
                onSubmitEditing={() => {
                  if (isSubmitEnabled && !isLoading) {
                    void handleRegister();
                  }
                }}
                error={errors.quartier}
                entranceDelayMs={560}
              />

              {/* Message de démonstration après validation locale */}
              {feedbackMessage ? (
                <View
                  style={styles.noticeBanner}
                  accessibilityLiveRegion="polite"
                  accessibilityRole="alert"
                >
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={20}
                    color={SUNGA_COLORS.orangePrimary}
                  />
                  <Text style={[SUNGA_TYPOGRAPHY.noticeText, styles.noticeText]}>
                    {feedbackMessage}
                  </Text>
                </View>
              ) : null}

              {/* Bouton principal */}
              <PrimaryButton
                title="Créer mon compte"
                onPress={() => void handleRegister()}
                disabled={!isSubmitEnabled}
                loading={isLoading}
                entranceDelayMs={600}
              />

              {/* Lien vers l'écran de connexion */}
              <View style={styles.loginRow}>
                <Text style={SUNGA_TYPOGRAPHY.footerText}>Vous avez déjà un compte ? </Text>
                <Pressable
                  onPress={handleBackToLogin}
                  style={styles.loginTrigger}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Se connecter"
                >
                  <Text style={SUNGA_TYPOGRAPHY.link}>Se connecter</Text>
                </Pressable>
              </View>
            </GlassCard>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: SUNGA_COLORS.primaryBg,
  },
  safeArea: {
    flex: 1,
  },
  keyboardView: {
    flex: 1,
  },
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
    maxWidth: 420,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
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
  cardHeader: {
    marginBottom: 22,
    alignItems: 'center',
  },
  cardHeaderCompact: {
    marginBottom: 16,
  },
  subtitle: {
    marginTop: 8,
    maxWidth: 330,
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
  noticeText: {
    flex: 1,
  },
  loginRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 20,
  },
  loginTrigger: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
});

export default RegisterScreen;
