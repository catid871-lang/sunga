import React, { useEffect, useState } from 'react';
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
import { requestEmailOtp, verifyEmailOtp } from '../services/supabaseClient';
import {
  canRequestOtpResend,
  canVerifyOtpAttempt,
  createInitialOtpThrottleState,
  formatOtpCountdown,
  getOtpRemainingSeconds,
  getOtpResendCooldownSeconds,
  isOtpCodeValid,
  isValidEmail,
  maskEmailAddress,
  OTP_MAX_VERIFY_ATTEMPTS,
  OtpThrottleState,
  recordOtpVerificationFailure,
  sanitizeOtpDigits,
  validateEmailInput,
  validateOtpInput,
} from '../utils/authValidation';
import { AuthInput } from './components/AuthInput';
import { BackgroundEffects } from './components/BackgroundEffects';
import { BrandHeader } from './components/BrandHeader';
import { GlassCard } from './components/GlassCard';
import { PrimaryButton } from './components/PrimaryButton';
import { SUNGA_COLORS, SUNGA_SURFACES } from './theme/colors';
import { SUNGA_TYPOGRAPHY } from './theme/typography';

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

  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [isRecoveryMode, setIsRecoveryMode] = useState(false);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState<string | undefined>(undefined);
  const [throttle, setThrottle] = useState<OtpThrottleState | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isLoading, setIsLoading] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  useEffect(() => {
    if (step !== 'otp') return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [step]);

  const handleRequestOtp = async () => {
    Keyboard.dismiss();
    setFeedbackMessage(null);

    const check = validateEmailInput(email);
    if (!check.isValid) {
      setEmailError(check.error);
      return;
    }

    setEmailError(undefined);
    setIsLoading(true);

    try {
      const outcome = await requestEmailOtp({
        email: check.normalizedEmail,
        shouldCreateUser: false,
      });

      if (!outcome.success) {
        setFeedbackMessage(
          outcome.errorMessage || "Impossible d'envoyer le code OTP par email.",
        );
        return;
      }

      const now = Date.now();
      setNowMs(now);
      setThrottle(createInitialOtpThrottleState(now, 0));
      setOtpCode('');
      setOtpError(undefined);
      setFeedbackMessage(
        `Un code à 6 chiffres a été envoyé à ${maskEmailAddress(check.normalizedEmail)}.`,
      );
      setStep('otp');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    Keyboard.dismiss();
    setFeedbackMessage(null);

    if (throttle) {
      const gate = canVerifyOtpAttempt(throttle, nowMs);
      if (!gate.allowed) {
        setOtpError(gate.reason);
        return;
      }
    }

    const codeCheck = validateOtpInput(otpCode);
    if (!codeCheck.isValid) {
      setOtpError(codeCheck.error);
      return;
    }

    setOtpError(undefined);
    setIsLoading(true);

    try {
      const outcome = await verifyEmailOtp({
        email: email.trim().toLowerCase(),
        token: codeCheck.sanitizedCode,
      });

      if (!outcome.success || !outcome.user) {
        if (throttle) {
          setThrottle((prev) => (prev ? recordOtpVerificationFailure(prev) : prev));
        }
        setOtpError(outcome.errorMessage || 'Code OTP invalide ou expiré.');
        return;
      }

      onAuthSuccess?.(outcome.user);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (isLoading) return;
    if (throttle) {
      const resendCheck = canRequestOtpResend(throttle, nowMs);
      if (!resendCheck.allowed) {
        setFeedbackMessage(
          `Veuillez patienter ${resendCheck.remainingCooldownSeconds} s avant de renvoyer un code.`,
        );
        return;
      }
    }

    setIsLoading(true);
    setFeedbackMessage(null);
    setOtpError(undefined);

    try {
      const normalizedEmail = email.trim().toLowerCase();
      const outcome = await requestEmailOtp({
        email: normalizedEmail,
        shouldCreateUser: false,
      });

      if (!outcome.success) {
        setFeedbackMessage(outcome.errorMessage || 'Échec du renvoi du code OTP.');
        return;
      }

      const now = Date.now();
      setNowMs(now);
      setThrottle((prev) =>
        createInitialOtpThrottleState(now, (prev?.resendCount ?? 0) + 1),
      );
      setOtpCode('');
      setFeedbackMessage(
        `Nouveau code à 6 chiffres envoyé à ${maskEmailAddress(normalizedEmail)}.`,
      );
    } finally {
      setIsLoading(false);
    }
  };

  const expirySeconds = throttle ? getOtpRemainingSeconds(throttle, nowMs) : 0;
  const resendCooldown = throttle ? getOtpResendCooldownSeconds(throttle, nowMs) : 0;
  const attemptsLeft = throttle
    ? Math.max(0, OTP_MAX_VERIFY_ATTEMPTS - throttle.failedAttempts)
    : OTP_MAX_VERIFY_ATTEMPTS;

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
              {step === 'email' ? (
                <>
                  <View style={[styles.cardHeader, isCompactScreen && styles.cardHeaderCompact]}>
                    <Text style={SUNGA_TYPOGRAPHY.title}>
                      {isRecoveryMode ? "Récupération d'accès" : 'Bon retour !'}
                    </Text>
                    <Text style={[SUNGA_TYPOGRAPHY.subtitle, styles.subtitle]}>
                      {isRecoveryMode
                        ? 'Saisissez votre adresse email pour recevoir un code à 6 chiffres.'
                        : 'Connectez-vous exclusivement avec votre adresse email.'}
                    </Text>
                  </View>

                  <AuthInput
                    label="Adresse email"
                    leftIconName="mail-outline"
                    value={email}
                    onChangeText={(text) => {
                      setEmail(text);
                      if (emailError) setEmailError(undefined);
                      if (feedbackMessage) setFeedbackMessage(null);
                    }}
                    placeholder="exemple@domaine.com"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="done"
                    onSubmitEditing={() => {
                      if (isValidEmail(email) && !isLoading) {
                        void handleRequestOtp();
                      }
                    }}
                    error={emailError}
                    entranceDelayMs={360}
                  />

                  <View style={styles.forgotRow}>
                    <Pressable
                      onPress={() => {
                        setIsRecoveryMode((prev) => !prev);
                        setFeedbackMessage(null);
                      }}
                      style={styles.forgotButton}
                      hitSlop={8}
                      accessibilityRole="button"
                    >
                      <Text style={SUNGA_TYPOGRAPHY.link}>
                        {isRecoveryMode
                          ? 'Connexion standard'
                          : 'Accès perdu ? Récupérer par email'}
                      </Text>
                    </Pressable>
                  </View>

                  {feedbackMessage ? (
                    <View style={styles.noticeBanner} accessibilityLiveRegion="polite">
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
                    title="Envoyer le code par email"
                    onPress={() => void handleRequestOtp()}
                    disabled={!isValidEmail(email)}
                    loading={isLoading}
                    entranceDelayMs={440}
                  />

                  <View style={styles.registerRow}>
                    <Text style={SUNGA_TYPOGRAPHY.footerText}>
                      Vous n'avez pas encore de compte ?{' '}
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
                </>
              ) : (
                <>
                  <View style={[styles.cardHeader, isCompactScreen && styles.cardHeaderCompact]}>
                    <Text style={SUNGA_TYPOGRAPHY.title}>Vérification 6 chiffres</Text>
                    <Text style={[SUNGA_TYPOGRAPHY.subtitle, styles.subtitle]}>
                      Code envoyé à {maskEmailAddress(email)}
                    </Text>
                  </View>

                  <AuthInput
                    label="Code OTP reçu par email"
                    leftIconName="key-outline"
                    value={otpCode}
                    onChangeText={(text) => {
                      setOtpCode(sanitizeOtpDigits(text));
                      if (otpError) setOtpError(undefined);
                    }}
                    placeholder="000000"
                    keyboardType="number-pad"
                    maxLength={6}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="done"
                    error={otpError}
                    entranceDelayMs={200}
                  />

                  <View style={styles.metaRow}>
                    <Text style={styles.metaText}>
                      {expirySeconds > 0
                        ? `Expiration : ${formatOtpCountdown(expirySeconds)}`
                        : 'Code expiré'}
                    </Text>
                    <Text style={styles.metaText}>
                      Tentatives : {attemptsLeft}/{OTP_MAX_VERIFY_ATTEMPTS}
                    </Text>
                  </View>

                  {feedbackMessage ? (
                    <View style={styles.noticeBanner} accessibilityLiveRegion="polite">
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
                    title="Vérifier et me connecter"
                    onPress={() => void handleVerifyOtp()}
                    disabled={
                      !isOtpCodeValid(otpCode) || attemptsLeft === 0 || expirySeconds === 0
                    }
                    loading={isLoading}
                    entranceDelayMs={280}
                  />

                  <View style={styles.otpActionsRow}>
                    <Pressable
                      onPress={() => {
                        setStep('email');
                        setOtpCode('');
                        setOtpError(undefined);
                        setFeedbackMessage(null);
                      }}
                      style={styles.registerTrigger}
                    >
                      <Text style={SUNGA_TYPOGRAPHY.footerText}>Modifier l'email</Text>
                    </Pressable>

                    <Pressable
                      disabled={resendCooldown > 0 || isLoading}
                      onPress={() => void handleResendOtp()}
                      style={styles.registerTrigger}
                    >
                      <Text style={SUNGA_TYPOGRAPHY.link}>
                        {resendCooldown > 0
                          ? `Renvoyer (${resendCooldown}s)`
                          : 'Renvoyer le code'}
                      </Text>
                    </Pressable>
                  </View>
                </>
              )}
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
  noticeText: { flex: 1 },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  metaText: {
    fontSize: 13,
    fontWeight: '600',
    color: SUNGA_COLORS.black,
  },
  otpActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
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
