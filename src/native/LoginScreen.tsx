import React, { useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { User } from '@supabase/supabase-js';
import {
  getAuthCallbackRedirectUrl,
  resendSignupConfirmationEmail,
  signInWithEmailPassword,
} from '../services/supabaseClient';
import { isValidEmail, validateEmailInput } from '../utils/authValidation';
import { AuthInput } from './components/AuthInput';
import { BackgroundEffects } from './components/BackgroundEffects';
import { BrandHeader } from './components/BrandHeader';
import { GlassCard } from './components/GlassCard';
import { PrimaryButton } from './components/PrimaryButton';
import { SUNGA_COLORS, SUNGA_SURFACES } from './theme/colors';
import { SUNGA_FONTS, SUNGA_TYPOGRAPHY } from './theme/typography';

export interface LoginScreenProps {
  onNavigateToRegister?: () => void;
  onAuthSuccess?: (user: User) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onNavigateToRegister,
  onAuthSuccess,
}) => {
  const { height, width } = useWindowDimensions();
  const isCompactScreen = height < 680 || width < 360;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [passwordError, setPasswordError] = useState<string | undefined>(undefined);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [resendSuccess, setResendSuccess] = useState<string | null>(null);

  const handleSignIn = async () => {
    Keyboard.dismiss();
    setFeedbackMessage(null);
    setResendSuccess(null);
    setUnconfirmedEmail(null);

    const emailCheck = validateEmailInput(email);
    if (!emailCheck.isValid) {
      setEmailError(emailCheck.error);
      return;
    }
    if (!password) {
      setPasswordError('Saisissez votre mot de passe.');
      return;
    }

    setEmailError(undefined);
    setPasswordError(undefined);
    setIsLoading(true);

    try {
      const outcome = await signInWithEmailPassword({
        email: emailCheck.normalizedEmail,
        password,
      });

      if (!outcome.success || !outcome.user) {
        if (outcome.emailNotConfirmed) {
          setUnconfirmedEmail(emailCheck.normalizedEmail);
        }
        setFeedbackMessage(
          outcome.errorMessage || 'Adresse e-mail ou mot de passe incorrect.',
        );
        return;
      }

      onAuthSuccess?.(outcome.user);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!unconfirmedEmail || isResending) return;
    setIsResending(true);
    setResendSuccess(null);
    try {
      const res = await resendSignupConfirmationEmail({
        email: unconfirmedEmail,
        emailRedirectTo: getAuthCallbackRedirectUrl(),
      });
      if (!res.success) {
        setFeedbackMessage(
          res.errorMessage || "Impossible de renvoyer l'e-mail de confirmation.",
        );
        return;
      }
      setResendSuccess(
        `Un nouveau lien de confirmation a été envoyé à ${unconfirmedEmail}.`,
      );
    } finally {
      setIsResending(false);
    }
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
            <BrandHeader compact={isCompactScreen} />

            <GlassCard compact={isCompactScreen}>
              <View style={[styles.cardHeader, isCompactScreen && styles.cardHeaderCompact]}>
                <Text style={SUNGA_TYPOGRAPHY.title}>Bon retour !</Text>
                <Text style={[SUNGA_TYPOGRAPHY.subtitle, styles.subtitle]}>
                  Connectez-vous avec votre adresse e-mail et votre mot de passe.
                </Text>
              </View>

              <AuthInput
                label="Adresse e-mail"
                leftIconName="mail-outline"
                value={email}
                onChangeText={(text) => {
                  setEmail(text);
                  if (emailError) setEmailError(undefined);
                  if (feedbackMessage) setFeedbackMessage(null);
                  if (unconfirmedEmail) setUnconfirmedEmail(null);
                }}
                placeholder="exemple@domaine.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                error={emailError}
                entranceDelayMs={240}
              />

              <AuthInput
                label="Mot de passe"
                leftIconName="lock-closed-outline"
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  if (passwordError) setPasswordError(undefined);
                  if (feedbackMessage) setFeedbackMessage(null);
                }}
                placeholder="Votre mot de passe"
                isPassword
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                onSubmitEditing={() => {
                  if (isValidEmail(email) && password.length > 0 && !isLoading) {
                    void handleSignIn();
                  }
                }}
                error={passwordError}
                entranceDelayMs={320}
              />

              {feedbackMessage ? (
                <View style={styles.noticeBanner} accessibilityLiveRegion="polite">
                  <Ionicons
                    name="information-circle-outline"
                    size={20}
                    color={SUNGA_COLORS.orangePrimary}
                  />
                  <View style={{ flex: 1, gap: 8 }}>
                    <Text style={SUNGA_TYPOGRAPHY.noticeText}>{feedbackMessage}</Text>
                    {unconfirmedEmail ? (
                      <Pressable
                        disabled={isResending}
                        onPress={() => void handleResendConfirmation()}
                        style={styles.resendInlineBtn}
                      >
                        <Text style={styles.resendInlineText}>
                          {isResending
                            ? 'Envoi en cours...'
                            : "Renvoyer l'e-mail de confirmation"}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ) : null}

              {resendSuccess ? (
                <View style={styles.noticeBanner} accessibilityLiveRegion="polite">
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={20}
                    color={SUNGA_COLORS.orangePrimary}
                  />
                  <Text style={[SUNGA_TYPOGRAPHY.noticeText, styles.noticeText]}>
                    {resendSuccess}
                  </Text>
                </View>
              ) : null}

              <PrimaryButton
                title="Se connecter"
                onPress={() => void handleSignIn()}
                disabled={!isValidEmail(email) || password.length === 0}
                loading={isLoading}
                entranceDelayMs={400}
              />

              <View style={styles.registerRow}>
                <Text style={SUNGA_TYPOGRAPHY.footerText}>
                  Vous n&apos;avez pas encore de compte ?{' '}
                </Text>
                <Pressable
                  onPress={() => onNavigateToRegister?.()}
                  style={styles.registerTrigger}
                  hitSlop={8}
                  accessibilityRole="button"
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
  safeArea: { flex: 1 },
  keyboardView: { flex: 1 },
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
    textAlign: 'center',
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
  resendInlineBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  resendInlineText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 14,
    color: SUNGA_COLORS.orangePrimary,
    textDecorationLine: 'underline',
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
