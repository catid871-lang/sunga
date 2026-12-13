import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Info, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { User } from '@supabase/supabase-js';
import {
  DEFAULT_DEMO_PROFILE,
  DEMO_CONVERSATIONS,
  DemoConversation,
  DemoProvider,
  ServiceCategoryId,
  UserProfileState,
} from './data/sungaMockData';
import {
  fetchSignedInProfileSnapshot,
  SignedInProfileSnapshot,
} from './services/registrationService';
import {
  getActiveSupabaseSession,
  requestEmailOtp,
  signOutSupabase,
  subscribeToSupabaseAuthChanges,
  verifyEmailOtp,
} from './services/supabaseClient';
import {
  AccountType,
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
  validateEmailInput,
  validateOtpInput,
} from './utils/authValidation';
import {
  appendDemoMessage,
  INITIAL_SEARCH_FILTERS,
  MainTabId,
  markConversationAsRead,
  openOrCreateProviderConversation,
  ProviderSearchFilters,
} from './utils/sungaLogic';
import { OtpSixBoxInput } from './components/auth/OtpSixBoxInput';
import { WebAuthInput } from './components/WebAuthInput';
import { WebBackgroundEffects } from './components/WebBackgroundEffects';
import { WebBrandHeader } from './components/WebBrandHeader';
import { WebGlassCard } from './components/WebGlassCard';
import { WebPrimaryButton } from './components/WebPrimaryButton';
import {
  RegisterSuccessSeed,
  WebRegisterScreen,
} from './components/WebRegisterScreen';
import { WebBottomNavigation } from './components/main/WebBottomNavigation';
import { WebChatScreen } from './components/main/WebChatScreen';
import { WebHomeScreen } from './components/main/WebHomeScreen';
import { WebProfileScreen } from './components/main/WebProfileScreen';
import { WebProviderDetailModal } from './components/main/WebProviderDetailModal';
import { WebProviderSetupAssistant } from './components/main/WebProviderSetupAssistant';
import { WebSearchScreen } from './components/main/WebSearchScreen';
import { WebSettingsScreen } from './components/main/WebSettingsScreen';
import { SungaI18nProvider, useSungaI18n } from './i18n';
import { SungaThemeProvider } from './theme/ThemeContext';

type AppRoute = 'login' | 'register' | 'main';

function getInitialRoute(): AppRoute {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return 'main';
    }
  }
  return 'login';
}

function hydrateProfileFromSupabaseUser(
  prev: UserProfileState,
  user: User,
): UserProfileState {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const accountType: AccountType =
    meta.account_type === 'provider' ? 'provider' : prev.accountType;
  return {
    ...prev,
    authUserId: user.id,
    email: user.email ?? prev.email ?? '',
    accountType,
    lastName:
      typeof meta.last_name === 'string' && meta.last_name
        ? meta.last_name
        : prev.lastName,
    middleName:
      typeof meta.middle_name === 'string' ? meta.middle_name : prev.middleName,
    firstName:
      typeof meta.first_name === 'string' && meta.first_name
        ? meta.first_name
        : prev.firstName,
    commune:
      typeof meta.commune === 'string' && meta.commune
        ? meta.commune
        : prev.commune,
    quartier:
      typeof meta.quartier === 'string' && meta.quartier
        ? meta.quartier
        : prev.quartier,
  };
}

function hydrateProfileFromDbSnapshot(
  prev: UserProfileState,
  snap: SignedInProfileSnapshot,
): UserProfileState {
  const p = snap.providerProfile;
  const indicativeRates =
    p && (p.minPrice !== null || p.maxPrice !== null)
      ? `${p.minPrice ?? 0} – ${p.maxPrice ?? p.minPrice ?? 0} ${p.currency}`
      : prev.providerDetails.indicativeRates;

  return {
    ...prev,
    authUserId: snap.authUserId,
    email: snap.email || prev.email,
    preferredLanguage: snap.preferredLanguage,
    avatarPath: snap.avatarPath,
    avatarPublicUrl: snap.avatarPublicUrl,
    accountType: snap.accountType,
    firstName: snap.firstName || prev.firstName,
    lastName: snap.lastName || prev.lastName,
    commune: snap.commune || prev.commune,
    quartier: snap.quartier || prev.quartier,
    providerDetails: p
      ? {
          ...prev.providerDetails,
          displayName: p.displayName,
          mainProfession: p.displayName || prev.providerDetails.mainProfession,
          description: p.bio || prev.providerDetails.description,
          yearsExperience:
            p.yearsExperience !== null
              ? `${p.yearsExperience} ans`
              : prev.providerDetails.yearsExperience,
          indicativeRates,
          minPrice: p.minPrice,
          maxPrice: p.maxPrice,
          currency: p.currency,
          isVisible: p.isVisible,
          accountStatus: p.accountStatus,
          verificationBadgeStatus: p.verificationBadgeStatus,
          isVerifiedDemo: p.verificationBadgeStatus === 'verified',
        }
      : prev.providerDetails,
  };
}

function buildProfileFromRegisterSeed(
  prev: UserProfileState,
  seed: RegisterSuccessSeed,
): UserProfileState {
  const indicativeRates =
    seed.minPrice !== null && seed.minPrice !== undefined
      ? seed.maxPrice !== null && seed.maxPrice !== undefined
        ? `${seed.minPrice} – ${seed.maxPrice} CDF`
        : `À partir de ${seed.minPrice} CDF`
      : 'À définir (CDF)';

  return {
    ...prev,
    authUserId: seed.authUserId,
    email: seed.email,
    preferredLanguage: seed.preferredLanguage,
    avatarPath: seed.avatarPath ?? null,
    avatarPublicUrl: seed.avatarPublicUrl ?? null,
    accountType: seed.accountType,
    lastName: seed.lastName,
    middleName: seed.middleName,
    firstName: seed.firstName,
    phoneDigits: '',
    commune: seed.commune,
    quartier: seed.quartier,
    joinedDemoDate: new Date().toLocaleDateString('fr-CD'),
    providerDetails:
      seed.accountType === 'provider'
        ? {
            displayName: seed.displayName || `${seed.firstName} ${seed.lastName}`,
            mainProfession: seed.category?.name || 'Prestataire SUNGA',
            categoryName: seed.category?.name,
            deferredCategoryName: seed.deferredCategory?.name ?? null,
            skills: seed.category?.name || '',
            yearsExperience:
              typeof seed.yearsExperience === 'number'
                ? `${seed.yearsExperience} ans`
                : 'Non renseignée',
            description: seed.bio || '',
            indicativeRates,
            minPrice: seed.minPrice ?? null,
            maxPrice: seed.maxPrice ?? null,
            currency: 'CDF',
            interventionZone:
              seed.serviceAreas && seed.serviceAreas.length > 0
                ? seed.serviceAreas.join(', ')
                : seed.commune,
            availability: 'À définir dans votre assistant professionnel',
            videoDemoLabel: 'À ajouter ultérieurement',
            portfolioLabels: [],
            isVerifiedDemo: false,
            isVisible: false,
            accountStatus: 'pending',
            verificationBadgeStatus: 'unverified',
            promotionStatus: 'none',
            promotionStartDate: '—',
            promotionEndDate: '—',
          }
        : prev.providerDetails,
  };
}

function AppContent() {
  const { t, isRTL, setLanguage } = useSungaI18n();
  const [activeRoute, setActiveRoute] = useState<AppRoute>(getInitialRoute);
  const [activeTab, setActiveTab] = useState<MainTabId>('home');
  const [showProviderSetupAssistant, setShowProviderSetupAssistant] =
    useState(false);
  const [registrationWarnings, setRegistrationWarnings] = useState<
    readonly string[]
  >([]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (activeRoute === 'login') {
      document.title = `SUNGA — ${t.auth.loginButton}`;
    } else if (activeRoute === 'register') {
      document.title = `SUNGA — ${t.auth.registerTitle}`;
    } else {
      document.title = `SUNGA — ${t.nav[activeTab] || activeTab}`;
    }
  }, [activeRoute, activeTab, t]);

  const [loginStep, setLoginStep] = useState<'email' | 'otp'>('email');
  const [isRecoveryMode, setIsRecoveryMode] = useState(false);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState<string | undefined>(undefined);
  const [otpThrottle, setOtpThrottle] = useState<OtpThrottleState | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isLoading, setIsLoading] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfileState>(DEFAULT_DEMO_PROFILE);
  const [searchFilters, setSearchFilters] = useState<ProviderSearchFilters>(
    INITIAL_SEARCH_FILTERS,
  );
  const [conversations, setConversations] = useState<readonly DemoConversation[]>(
    DEMO_CONVERSATIONS,
  );
  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    null,
  );
  const [selectedProvider, setSelectedProvider] = useState<DemoProvider | null>(
    null,
  );

  // Persistance et suivi réactif de session Supabase (auth.uid() + profiles)
  useEffect(() => {
    let active = true;

    const syncUser = async (user: User) => {
      const snapshot = await fetchSignedInProfileSnapshot(
        user.id,
        user.email ?? '',
      );
      if (!active) return;
      if (snapshot?.found) {
        setProfile((prev) => hydrateProfileFromDbSnapshot(prev, snapshot));
        void setLanguage(snapshot.preferredLanguage);
      } else {
        setProfile((prev) => hydrateProfileFromSupabaseUser(prev, user));
      }
    };

    void getActiveSupabaseSession()
      .then(async (session) => {
        if (!active || !session?.user) return;
        await syncUser(session.user);
        if (active) {
          setActiveRoute('main');
        }
      })
      .catch(() => {
        // Ignorer silencieusement si la session initiale n'est pas disponible
      });

    const unsubscribe = subscribeToSupabaseAuthChanges((event, session) => {
      if (!active) return;
      if (event === 'SIGNED_OUT' || !session?.user) {
        setProfile((prev) => ({
          ...prev,
          authUserId: null,
        }));
        return;
      }
      void syncUser(session.user);
      if (event === 'TOKEN_REFRESHED') {
        setActiveRoute('main');
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (loginStep !== 'otp') return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [loginStep]);

  const unreadChatCount = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unreadCount, 0),
    [conversations],
  );

  const navigateTo = (route: AppRoute) => {
    setActiveRoute(route);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleRequestLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setNoticeMessage(null);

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
        setNoticeMessage(
          outcome.errorMessage || "Impossible d'envoyer le code OTP par email.",
        );
        return;
      }

      const now = Date.now();
      setNowMs(now);
      setOtpThrottle(createInitialOtpThrottleState(now, 0));
      setOtpCode('');
      setOtpError(undefined);
      setNoticeMessage(
        `Un code de vérification à 6 chiffres a été envoyé à ${maskEmailAddress(check.normalizedEmail)}.`,
      );
      setLoginStep('otp');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyLoginOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setNoticeMessage(null);

    if (otpThrottle) {
      const gate = canVerifyOtpAttempt(otpThrottle, nowMs);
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
      const normalizedEmail = email.trim().toLowerCase();
      const outcome = await verifyEmailOtp({
        email: normalizedEmail,
        token: codeCheck.sanitizedCode,
      });

      if (!outcome.success || !outcome.user) {
        if (otpThrottle) {
          setOtpThrottle((prev) =>
            prev ? recordOtpVerificationFailure(prev) : prev,
          );
        }
        setOtpError(outcome.errorMessage || 'Code OTP invalide ou expiré.');
        return;
      }

      const loggedUser = outcome.user;
      const snapshot = await fetchSignedInProfileSnapshot(
        loggedUser.id,
        loggedUser.email ?? normalizedEmail,
      );
      if (snapshot?.found) {
        setProfile((prev) => hydrateProfileFromDbSnapshot(prev, snapshot));
        void setLanguage(snapshot.preferredLanguage);
      } else {
        setProfile((prev) => hydrateProfileFromSupabaseUser(prev, loggedUser));
      }

      setShowProviderSetupAssistant(false);
      setOtpCode('');
      setLoginStep('email');
      setIsRecoveryMode(false);
      setNoticeMessage(null);
      setActiveTab('home');
      navigateTo('main');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendLoginOtp = async () => {
    if (isLoading) return;
    if (otpThrottle) {
      const resendCheck = canRequestOtpResend(otpThrottle, nowMs);
      if (!resendCheck.allowed) {
        setNoticeMessage(
          `Veuillez patienter ${resendCheck.remainingCooldownSeconds} s avant de demander un nouveau code.`,
        );
        return;
      }
    }

    setIsLoading(true);
    setNoticeMessage(null);
    setOtpError(undefined);

    try {
      const normalizedEmail = email.trim().toLowerCase();
      const outcome = await requestEmailOtp({
        email: normalizedEmail,
        shouldCreateUser: false,
      });

      if (!outcome.success) {
        setNoticeMessage(outcome.errorMessage || 'Échec du renvoi du code OTP.');
        return;
      }

      const now = Date.now();
      setNowMs(now);
      setOtpThrottle((prev) =>
        createInitialOtpThrottleState(now, (prev?.resendCount ?? 0) + 1),
      );
      setOtpCode('');
      setNoticeMessage(
        `Un nouveau code à 6 chiffres a été envoyé à ${maskEmailAddress(normalizedEmail)}.`,
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOutSupabase();
    setProfile((prev) => ({
      ...prev,
      authUserId: null,
    }));
    setShowProviderSetupAssistant(false);
    setRegistrationWarnings([]);
    setLoginStep('email');
    setOtpCode('');
    setOtpError(undefined);
    setOtpThrottle(null);
    setIsRecoveryMode(false);
    setNoticeMessage('Vous êtes déconnecté en toute sécurité.');
    navigateTo('login');
  };

  const handleHomeSearch = (query: string, categoryId?: ServiceCategoryId) => {
    setSearchFilters((prev) => ({
      ...prev,
      query,
      categoryId: categoryId ?? prev.categoryId,
      userCommune: profile.commune,
    }));
    setActiveTab('search');
  };

  const handleStartChatWithProvider = (provider: DemoProvider) => {
    const result = openOrCreateProviderConversation(conversations, provider);
    setConversations(result.conversations);
    setActiveConversationId(result.conversationId);
    setSelectedProvider(null);
    setActiveTab('chat');
  };

  if (activeRoute === 'main') {
    return (
      <div
        className="relative min-h-dvh w-full overflow-x-hidden bg-[#FFFFFF] dark:bg-[#0A0E1A] pb-28 text-[#000000] dark:text-[#FFFFFF] transition-colors"
        dir={isRTL ? 'rtl' : 'ltr'}
      >
        <WebBackgroundEffects />

        <main className="relative mx-auto w-full max-w-5xl px-4 pt-5 sm:px-6 sm:pt-7">
          {activeTab === 'home' ? (
            showProviderSetupAssistant && profile.accountType === 'provider' ? (
              <WebProviderSetupAssistant
                profile={profile}
                warnings={registrationWarnings}
                onGoToProfile={() => {
                  setShowProviderSetupAssistant(false);
                  setActiveTab('profile');
                }}
                onGoToHome={() => setShowProviderSetupAssistant(false)}
              />
            ) : (
              <WebHomeScreen
                firstName={profile.firstName}
                userCommune={profile.commune}
                userQuartier={profile.quartier}
                onSearchSubmit={handleHomeSearch}
                onSelectProvider={setSelectedProvider}
              />
            )
          ) : null}

          {activeTab === 'search' ? (
            <WebSearchScreen
              filters={searchFilters}
              onChangeFilters={setSearchFilters}
              onSelectProvider={setSelectedProvider}
            />
          ) : null}

          {activeTab === 'chat' ? (
            <WebChatScreen
              conversations={conversations}
              activeConversationId={activeConversationId}
              onOpenConversation={(id) => {
                setConversations((prev) => markConversationAsRead(prev, id));
                setActiveConversationId(id);
              }}
              onCloseConversation={() => setActiveConversationId(null)}
              onSendMessage={(id, text) =>
                setConversations((prev) => appendDemoMessage(prev, id, text))
              }
            />
          ) : null}

          {activeTab === 'profile' ? (
            <WebProfileScreen
              profile={profile}
              onUpdateProfile={setProfile}
              onSignOutToLogin={() => void handleSignOut()}
            />
          ) : null}

          {activeTab === 'settings' ? (
            <WebSettingsScreen onBackToLogin={() => void handleSignOut()} />
          ) : null}
        </main>

        {!(activeTab === 'chat' && activeConversationId) ? (
          <WebBottomNavigation
            activeTab={activeTab}
            onSelectTab={(tab) => {
              setActiveTab(tab);
              if (typeof window !== 'undefined') {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
            unreadChatCount={unreadChatCount}
          />
        ) : null}

        <WebProviderDetailModal
          provider={selectedProvider}
          onClose={() => setSelectedProvider(null)}
          onStartChat={handleStartChatWithProvider}
        />
      </div>
    );
  }

  const expirySeconds = otpThrottle
    ? getOtpRemainingSeconds(otpThrottle, nowMs)
    : 0;
  const resendCooldown = otpThrottle
    ? getOtpResendCooldownSeconds(otpThrottle, nowMs)
    : 0;
  const attemptsLeft = otpThrottle
    ? Math.max(0, OTP_MAX_VERIFY_ATTEMPTS - otpThrottle.failedAttempts)
    : OTP_MAX_VERIFY_ATTEMPTS;

  return (
    <div
      className="relative flex min-h-dvh w-full flex-col justify-center overflow-x-hidden bg-[#FFFFFF] dark:bg-[#0A0E1A] px-4 py-6 sm:px-6 sm:py-10 text-[#000000] dark:text-[#FFFFFF] transition-colors"
      dir={isRTL ? 'rtl' : 'ltr'}
    >
      <WebBackgroundEffects />

      {activeRoute === 'register' ? (
        <WebRegisterScreen
          onNavigateToLogin={() => navigateTo('login')}
          onRegisterSuccess={(seed) => {
            setProfile((prev) => buildProfileFromRegisterSeed(prev, seed));
            void setLanguage(seed.preferredLanguage);
            setRegistrationWarnings(seed.warnings ?? []);
            // Redirection selon le rôle : Client -> Accueil client ; Prestataire -> Assistant de configuration professionnelle
            setShowProviderSetupAssistant(seed.accountType === 'provider');
            setActiveTab('home');
            navigateTo('main');
          }}
        />
      ) : (
        <main className="relative z-10 mx-auto flex w-full max-w-[440px] flex-col items-center">
          <WebBrandHeader />

          <WebGlassCard>
            {loginStep === 'email' ? (
              <form onSubmit={handleRequestLoginOtp} noValidate>
                <div className="mb-6 text-center">
                  <h2 className="text-[1.75rem] font-bold leading-tight tracking-[0.01em] text-[#000000] dark:text-[#FFFFFF]">
                    {isRecoveryMode ? "Récupération d'accès" : t.auth.loginTitle}
                  </h2>
                  <p className="mt-2 text-[1rem] font-normal leading-6 text-[#4D4D4D] dark:text-[#A6B2C8]">
                    {isRecoveryMode
                      ? 'Saisissez votre adresse email SUNGA pour recevoir un code à 6 chiffres et retrouver votre accès.'
                      : 'Connectez-vous exclusivement avec votre adresse email et un code à 6 chiffres.'}
                  </p>
                </div>

                <WebAuthInput
                  label="Adresse email"
                  isEmail
                  leftIcon={<Mail className="h-5 w-5" />}
                  value={email}
                  onChange={(val) => {
                    setEmail(val);
                    if (emailError) setEmailError(undefined);
                    if (noticeMessage) setNoticeMessage(null);
                  }}
                  placeholder="exemple@domaine.com"
                  autoComplete="email"
                  error={emailError}
                  entranceDelay={0.2}
                />

                <div className="-mt-1 mb-4 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setIsRecoveryMode((prev) => !prev);
                      setNoticeMessage(null);
                    }}
                    className="min-h-[44px] cursor-pointer px-1.5 text-[0.875rem] font-bold text-[#FF7900] transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7900]"
                  >
                    {isRecoveryMode
                      ? 'Revenir à la connexion standard'
                      : 'Accès perdu ? Récupérer par email'}
                  </button>
                </div>

                {noticeMessage ? (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mb-4 flex items-start gap-2.5 rounded-xl border-[1.5px] border-[#FF7900] bg-[#FF7900]/[0.08] px-3.5 py-3 text-[0.9375rem] leading-5 text-[#000000] dark:text-[#FFFFFF]"
                  >
                    <Info
                      className="mt-0.5 h-5 w-5 shrink-0 text-[#FF7900]"
                      aria-hidden="true"
                    />
                    <span>{noticeMessage}</span>
                  </div>
                ) : null}

                <WebPrimaryButton
                  label="Envoyer le code par email"
                  disabled={!isValidEmail(email)}
                  loading={isLoading}
                  entranceDelay={0.26}
                />

                <div className="mt-5 flex flex-wrap items-center justify-center gap-x-1.5 text-center text-[0.9375rem] leading-6">
                  <span className="text-[#4D4D4D] dark:text-[#A6B2C8]">
                    {t.auth.noAccount}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigateTo('register')}
                    className="inline-flex min-h-[44px] cursor-pointer items-center px-1.5 font-bold text-[#FF7900] transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7900]"
                  >
                    {t.auth.registerLink}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleVerifyLoginOtp} noValidate>
                <div className="mb-5 text-center">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FF7900]/15 text-[#FF7900]">
                    <ShieldCheck className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <h2 className="text-[1.5rem] font-bold text-[#000000] dark:text-[#FFFFFF]">
                    Vérification à 6 chiffres
                  </h2>
                  <p className="mt-1.5 text-[0.9375rem] leading-6 text-[#4D4D4D] dark:text-[#A6B2C8]">
                    Code envoyé à{' '}
                    <strong className="text-[#000000] dark:text-[#FFFFFF]">
                      {maskEmailAddress(email)}
                    </strong>
                  </p>
                </div>

                <OtpSixBoxInput
                  label="Code OTP reçu par email"
                  value={otpCode}
                  onChange={(val) => {
                    setOtpCode(val);
                    if (otpError) setOtpError(undefined);
                  }}
                  error={otpError}
                  disabled={isLoading}
                />

                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D9D9D9] dark:border-[#334155] bg-[#F2F2F2] dark:bg-[#1E293B] px-3.5 py-2.5 text-[0.8125rem] tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#000000] dark:text-[#FFFFFF]">
                    <Clock className="h-4 w-4 text-[#FF7900]" aria-hidden="true" />
                    {expirySeconds > 0
                      ? `Expiration : ${formatOtpCountdown(expirySeconds)}`
                      : 'Code expiré'}
                  </span>
                  <span className="font-bold text-[#737373] dark:text-[#CBD5E1]">
                    Tentatives : {attemptsLeft} / {OTP_MAX_VERIFY_ATTEMPTS}
                  </span>
                </div>

                {noticeMessage ? (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mb-4 flex items-start gap-2.5 rounded-xl border-[1.5px] border-[#FF7900] bg-[#FF7900]/[0.08] px-3.5 py-3 text-[0.9375rem] leading-5 text-[#000000] dark:text-[#FFFFFF]"
                  >
                    <Info
                      className="mt-0.5 h-5 w-5 shrink-0 text-[#FF7900]"
                      aria-hidden="true"
                    />
                    <span>{noticeMessage}</span>
                  </div>
                ) : null}

                <WebPrimaryButton
                  label="Vérifier et me connecter"
                  disabled={
                    !isOtpCodeValid(otpCode) ||
                    attemptsLeft === 0 ||
                    expirySeconds === 0
                  }
                  loading={isLoading}
                  entranceDelay={0.14}
                />

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setLoginStep('email');
                      setOtpCode('');
                      setOtpError(undefined);
                      setNoticeMessage(null);
                    }}
                    className="min-h-[44px] cursor-pointer px-2 text-[0.875rem] font-bold text-[#737373] dark:text-[#CBD5E1] hover:text-[#000000] dark:hover:text-[#FFFFFF]"
                  >
                    Modifier l&apos;email
                  </button>

                  <button
                    type="button"
                    disabled={resendCooldown > 0 || isLoading}
                    onClick={handleResendLoginOtp}
                    className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 px-2 text-[0.875rem] font-bold text-[#FF7900] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {resendCooldown > 0
                        ? `Renvoyer (${resendCooldown} s)`
                        : 'Renvoyer le code'}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </WebGlassCard>
        </main>
      )}
    </div>
  );
}

export default function App() {
  return (
    <SungaI18nProvider>
      <SungaThemeProvider>
        <AppContent />
      </SungaThemeProvider>
    </SungaI18nProvider>
  );
}
