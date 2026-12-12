import React, { useRef, useState } from 'react';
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
import {
  CountryDialCode,
  DEFAULT_COUNTRY_CODE,
} from '../data/countryCodes';
import {
  executeIsolatedLogin,
  formatPhoneDisplay,
  isLoginFormSubmittable,
  LoginValidationErrors,
  sanitizePhoneDigits,
  validateLoginFields,
} from '../utils/authValidation';
import { AuthInput } from './components/AuthInput';
import { BackgroundEffects } from './components/BackgroundEffects';
import { BrandHeader } from './components/BrandHeader';
import { GlassCard } from './components/GlassCard';
import { PrimaryButton } from './components/PrimaryButton';
import { SUNGA_COLORS, SUNGA_SURFACES } from './theme/colors';
import { SUNGA_TYPOGRAPHY } from './theme/typography';

export interface LoginScreenProps {
  /**
   * Callback optionnel pour la navigation vers le futur écran d'inscription
   * (compatible Expo Router, React Navigation ou navigation personnalisée).
   */
  onNavigateToRegister?: () => void;
  /**
   * Callback optionnel après validation locale de démonstration pour accéder
   * aux écrans principaux SUNGA sans conserver le mot de passe.
   */
  onAuthDemoSuccess?: (seed: { dialCode: string; phoneDigits: string }) => void;
}

/**
 * SUNGA — Premier écran : Connexion
 * Compatible Android en priorité et iOS dès le départ.
 * Aucun backend connecté à ce stade ; validation locale isolée dans handleLogin().
 */
export const LoginScreen: React.FC<LoginScreenProps> = ({
  onNavigateToRegister,
  onAuthDemoSuccess,
}) => {
  const { height, width } = useWindowDimensions();
  const isCompactScreen = height < 680 || width < 360;

  const passwordInputRef = useRef<TextInput>(null);

  const [selectedCountry, setSelectedCountry] = useState<CountryDialCode>(DEFAULT_COUNTRY_CODE);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<LoginValidationErrors>({});
  const [isLoading, setIsLoading] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const isSubmitEnabled = isLoginFormSubmittable(phoneNumber, password);

  const handlePhoneChange = (rawText: string) => {
    const formatted = formatPhoneDisplay(rawText, selectedCountry.maxDigits);
    setPhoneNumber(formatted);
    if (errors.phone) {
      setErrors((prev) => ({ ...prev, phone: undefined }));
    }
    if (feedbackMessage) {
      setFeedbackMessage(null);
    }
  };

  const handlePasswordChange = (text: string) => {
    setPassword(text);
    if (errors.password) {
      setErrors((prev) => ({ ...prev, password: undefined }));
    }
    if (feedbackMessage) {
      setFeedbackMessage(null);
    }
  };

  const handleCountrySelect = (country: CountryDialCode) => {
    setSelectedCountry(country);
    setPhoneNumber((prev) => formatPhoneDisplay(prev, country.maxDigits));
    setErrors((prev) => ({ ...prev, phone: undefined }));
  };

  /**
   * Fonction isolée prête pour intégrer ultérieurement le véritable
   * service d'authentification SUNGA. Aucun mot de passe n'est stocké localement.
   */
  const handleLogin = async () => {
    Keyboard.dismiss();
    setFeedbackMessage(null);

    const localValidation = validateLoginFields(phoneNumber, password, selectedCountry);
    if (!localValidation.isValid) {
      setErrors(localValidation.errors);
      return;
    }

    setErrors({});
    setIsLoading(true);

    try {
      const outcome = await executeIsolatedLogin({
        phoneInput: phoneNumber,
        passwordInput: password,
        country: selectedCountry,
      });

      if (outcome.status === 'validation_error' && outcome.errors) {
        setErrors(outcome.errors);
        return;
      }

      setFeedbackMessage(outcome.message);
      onAuthDemoSuccess?.({
        dialCode: selectedCountry.dialCode,
        phoneDigits: sanitizePhoneDigits(phoneNumber),
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = () => {
    Keyboard.dismiss();
    setFeedbackMessage(
      'La récupération de mot de passe par SMS sera activée dans une prochaine phase.',
    );
  };

  const handleCreateAccount = () => {
    Keyboard.dismiss();
    if (onNavigateToRegister) {
      onNavigateToRegister();
      return;
    }
    setFeedbackMessage(
      "L'écran de création de compte SUNGA sera relié dans la prochaine étape.",
    );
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
            {/* A. En-tête de marque */}
            <BrandHeader compact={isCompactScreen} />

            {/* Carte centrale Glassmorphism */}
            <GlassCard compact={isCompactScreen}>
              {/* B. Titre principal */}
              <View style={[styles.cardHeader, isCompactScreen && styles.cardHeaderCompact]}>
                <Text style={SUNGA_TYPOGRAPHY.title}>Bon retour !</Text>
                <Text style={[SUNGA_TYPOGRAPHY.subtitle, styles.subtitle]}>
                  Connectez-vous pour continuer avec SUNGA.
                </Text>
              </View>

              {/* C. Champ numéro de téléphone */}
              <AuthInput
                label="Numéro de téléphone"
                leftIconName="call-outline"
                isPhone
                selectedCountry={selectedCountry}
                onSelectCountry={handleCountrySelect}
                value={phoneNumber}
                onChangeText={handlePhoneChange}
                placeholder={selectedCountry.placeholder}
                keyboardType="phone-pad"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                onSubmitEditing={() => passwordInputRef.current?.focus()}
                error={errors.phone}
                entranceDelayMs={360}
              />

              {/* D. Champ mot de passe */}
              <AuthInput
                inputRef={passwordInputRef}
                label="Mot de passe"
                leftIconName="lock-closed-outline"
                isPassword
                value={password}
                onChangeText={handlePasswordChange}
                placeholder="Votre mot de passe"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                onSubmitEditing={() => {
                  if (isSubmitEnabled && !isLoading) {
                    void handleLogin();
                  }
                }}
                error={errors.password}
                entranceDelayMs={420}
              />

              {/* E. Mot de passe oublié */}
              <View style={styles.forgotRow}>
                <Pressable
                  onPress={handleForgotPassword}
                  style={styles.forgotButton}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Mot de passe oublié ?"
                >
                  <Text style={SUNGA_TYPOGRAPHY.link}>Mot de passe oublié ?</Text>
                </Pressable>
              </View>

              {/* Message d'information contextuel (démonstration / récupération phase 2) */}
              {feedbackMessage ? (
                <View
                  style={styles.noticeBanner}
                  accessibilityLiveRegion="polite"
                  accessibilityRole="alert"
                >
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

              {/* F. Bouton de connexion */}
              <PrimaryButton
                title="Se connecter"
                onPress={() => void handleLogin()}
                disabled={!isSubmitEnabled}
                loading={isLoading}
                entranceDelayMs={480}
              />

              {/* G. Création de compte */}
              <View style={styles.registerRow}>
                <Text style={SUNGA_TYPOGRAPHY.footerText}>
                  Vous n'avez pas encore de compte ?{' '}
                </Text>
                <Pressable
                  onPress={handleCreateAccount}
                  style={styles.registerTrigger}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Créer un compte"
                >
                  <Text style={SUNGA_TYPOGRAPHY.link}>Créer un compte</Text>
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
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 24,
  },
  scrollContentCompact: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  cardHeader: {
    marginBottom: 22,
    alignItems: 'center',
  },
  cardHeaderCompact: {
    marginBottom: 16,
  },
  subtitle: {
    marginTop: 6,
    maxWidth: 300,
  },
  forgotRow: {
    alignItems: 'flex-end',
    marginTop: -4,
    marginBottom: 18,
  },
  forgotButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 6,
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
  registerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 20,
  },
  registerTrigger: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
});

export default LoginScreen;
