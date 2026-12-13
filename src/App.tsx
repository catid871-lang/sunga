import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, Mail, RefreshCw } from 'lucide-react';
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
  buildRegistrationPayloadFromDraftOrUser,
  clearPendingRegistrationDraft,
  fetchSignedInProfileSnapshot,
  finalizeSungaRegistration,
  loadPendingRegistrationDraft,
  SignedInProfileSnapshot,
} from './services/registrationService';
import {
  AUTH_CALLBACK_PATH,
  getActiveSupabaseSession,
  getAuthCallbackRedirectUrl,
  resendSignupConfirmationEmail,
  signInWithEmailPassword,
  signOutSupabase,
  subscribeToSupabaseAuthChanges,
} from './services/supabaseClient';
import {
  AccountType,
  isValidEmail,
  parseAuthCallbackParams,
  validateEmailInput,
  validatePasswordInput,
} from './utils/authValidation';
import {
  appendDemoMessage,
  INITIAL_SEARCH_FILTERS,
  MainTabId,
  markConversationAsRead,
  openOrCreateProviderConversation,
  ProviderSearchFilters,
} from './utils/sungaLogic';
import { WebAuthCallbackScreen } from './components/auth/WebAuthCallbackScreen';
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

type AppRoute = 'login' | 'register' | 'auth_callback' | 'main';

function getInitialRoute(): AppRoute {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return 'main';
    }
    const cleanPath = window.location.pathname.replace(/\/+$/, '');
    const callbackParams = parseAuthCallbackParams(
      window.location.search,
      window.location.hash,
    );
    if (cleanPath === AUTH_CALLBACK_PATH || callbackParams.hasAnyAuthParams) {
      return 'auth_callback';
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
  const activeRouteRef = useRef<AppRoute>(activeRoute);
  activeRouteRef.current = activeRoute;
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
    } else if (activeRoute === 'auth_callback') {
      document.title = 'SUNGA — Confirmation de votre adresse e-mail';
    } else {
      document.title = `SUNGA — ${t.nav[activeTab] || activeTab}`;
    }
  }, [activeRoute, activeTab, t]);

  // Connexion e-mail + mot de passe
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [passwordError, setPasswordError] = useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [loginErrorMessage, setLoginErrorMessage] = useState<string | null>(null);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isResending, setIsResending] = useState(false);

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

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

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

    if (activeRoute !== 'auth_callback') {
      void getActiveSupabaseSession()
        .then(async (session) => {
          if (!active || !session?.user) return;
          if (!session.user.email_confirmed_at) return;
          await syncUser(session.user);
          if (active) {
            setActiveRoute('main');
          }
        })
        .catch(() => {
          // Ignorer silencieusement si la session initiale n'est pas disponible
        });
    }

    const unsubscribe = subscribeToSupabaseAuthChanges((event, session) => {
      if (!active) return;
      if (event === 'SIGNED_OUT' || !session?.user) {
        setProfile((prev) => ({
          ...prev,
          authUserId: null,
        }));
        return;
      }
      // Ne jamais court-circuiter WebAuthCallbackScreen pendant le traitement du callback
      if (activeRouteRef.current === 'auth_callback') {
        return;
      }
      if (session.user.email_confirmed_at) {
        void syncUser(session.user);
        if (event === 'TOKEN_REFRESHED') {
          setActiveRoute((curr) => (curr === 'auth_callback' ? curr : 'main'));
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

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

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNoticeMessage(null);
    setLoginErrorMessage(null);
    setUnconfirmedEmail(null);

    const emailCheck = validateEmailInput(email);
    const passwordCheck = validatePasswordInput(password);

    if (!emailCheck.isValid || !passwordCheck.isValid) {
      setEmailError(emailCheck.error);
      setPasswordError(passwordCheck.error);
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
        setLoginErrorMessage(
          outcome.errorMessage ||
            'Adresse e-mail ou mot de passe incorrect.',
        );
        return;
      }

      const loggedUser = outcome.user;
      const confirmedEmail = loggedUser.email ?? emailCheck.normalizedEmail;
      let snapshot = await fetchSignedInProfileSnapshot(
        loggedUser.id,
        confirmedEmail,
      );

      // Si l'utilisateur vient de confirmer son e-mail ailleurs et se connecte pour la 1re fois,
      // finaliser son profil de façon idempotente sans créer de doublon
      if (!snapshot?.found) {
        const matchingDraft = loadPendingRegistrationDraft(confirmedEmail);
        const payload = buildRegistrationPayloadFromDraftOrUser({
          userId: loggedUser.id,
          email: confirmedEmail,
          userMetadata: (loggedUser.user_metadata ?? {}) as Record<string, unknown>,
          draft: matchingDraft,
        });
        const finRes = await finalizeSungaRegistration(payload);
        if (finRes.success) {
          clearPendingRegistrationDraft();
          snapshot = await fetchSignedInProfileSnapshot(
            loggedUser.id,
            confirmedEmail,
          );
          if (payload.accountType === 'provider') {
            setShowProviderSetupAssistant(true);
          }
        }
      }

      if (snapshot?.found) {
        setProfile((prev) => hydrateProfileFromDbSnapshot(prev, snapshot));
        void setLanguage(snapshot.preferredLanguage);
      } else {
        setProfile((prev) => hydrateProfileFromSupabaseUser(prev, loggedUser));
      }

      setPassword('');
      setNoticeMessage(null);
      setLoginErrorMessage(null);
      setUnconfirmedEmail(null);
      setActiveTab('home');
      navigateTo('main');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendUnconfirmedEmail = async () => {
    if (!unconfirmedEmail || isResending || resendCooldown > 0) return;
    setIsResending(true);
    setNoticeMessage(null);

    try {
      const res = await resendSignupConfirmationEmail({
        email: unconfirmedEmail,
        emailRedirectTo: getAuthCallbackRedirectUrl(),
      });
      if (!res.success) {
        setLoginErrorMessage(
          res.errorMessage ||
            "Impossible de renvoyer l'e-mail de confirmation.",
        );
        return;
      }
      setResendCooldown(60);
      setLoginErrorMessage(null);
      setNoticeMessage(
        `Un nouveau lien de confirmation vient d'être envoyé à ${unconfirmedEmail}. Ouvrez votre boîte e-mail et cliquez sur le lien pour activer votre compte.`,
      );
    } finally {
      setIsResending(false);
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
    setPassword('');
    setLoginErrorMessage(null);
    setUnconfirmedEmail(null);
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

  return (
    <div
      className="relative flex min-h-dvh w-full flex-col justify-center overflow-x-hidden bg-[#FFFFFF] dark:bg-[#0A0E1A] px-4 py-6 sm:px-6 sm:py-10 text-[#000000] dark:text-[#FFFFFF] transition-colors"
      dir={isRTL ? 'rtl' : 'ltr'}
    >
      <WebBackgroundEffects />

      {activeRoute === 'auth_callback' ? (
        <WebAuthCallbackScreen
          onConfirmedIntoExistingProfile={(snapshot) => {
            setProfile((prev) => hydrateProfileFromDbSnapshot(prev, snapshot));
            void setLanguage(snapshot.preferredLanguage);
            setShowProviderSetupAssistant(false);
            setActiveTab('home');
            navigateTo('main');
          }}
          onConfirmedNewProfile={(seed) => {
            setProfile((prev) => buildProfileFromRegisterSeed(prev, seed));
            void setLanguage(seed.preferredLanguage);
            setRegistrationWarnings(seed.warnings ?? []);
            // Redirection selon le rôle confirmé : Client -> Accueil ; Prestataire -> Assistant pro
            setShowProviderSetupAssistant(seed.accountType === 'provider');
            setActiveTab('home');
            navigateTo('main');
          }}
          onNavigateToLogin={(prefillEmail) => {
            if (prefillEmail) setEmail(prefillEmail);
            navigateTo('login');
          }}
        />
      ) : activeRoute === 'register' ? (
        <WebRegisterScreen
          onNavigateToLogin={(prefillEmail) => {
            if (prefillEmail) setEmail(prefillEmail);
            navigateTo('login');
          }}
          onRegisterSuccess={(seed) => {
            setProfile((prev) => buildProfileFromRegisterSeed(prev, seed));
            void setLanguage(seed.preferredLanguage);
            setRegistrationWarnings(seed.warnings ?? []);
            setShowProviderSetupAssistant(seed.accountType === 'provider');
            setActiveTab('home');
            navigateTo('main');
          }}
        />
      ) : (
        <main className="relative z-10 mx-auto flex w-full max-w-[440px] flex-col items-center">
          <WebBrandHeader />

          <WebGlassCard>
            <form onSubmit={handleLoginSubmit} noValidate>
              <div className="mb-6 text-center">
                <h2 className="text-[1.75rem] font-bold leading-tight tracking-[0.01em] text-[#000000] dark:text-[#FFFFFF]">
                  {t.auth.loginTitle}
                </h2>
                <p className="mt-2 text-[1rem] font-normal leading-6 text-[#4D4D4D] dark:text-[#A6B2C8]">
                  Connectez-vous avec votre adresse e-mail et votre mot de passe.
                </p>
              </div>

              <WebAuthInput
                label="Adresse e-mail"
                isEmail
                leftIcon={<Mail className="h-5 w-5" />}
                value={email}
                onChange={(val) => {
                  setEmail(val);
                  if (emailError) setEmailError(undefined);
                  if (loginErrorMessage) setLoginErrorMessage(null);
                  if (noticeMessage) setNoticeMessage(null);
                  if (unconfirmedEmail) setUnconfirmedEmail(null);
                }}
                placeholder="exemple@domaine.com"
                autoComplete="email"
                error={emailError}
                entranceDelay={0.16}
              />

              <WebAuthInput
                label="Mot de passe"
                isPassword
                value={password}
                onChange={(val) => {
                  setPassword(val);
                  if (passwordError) setPasswordError(undefined);
                  if (loginErrorMessage) setLoginErrorMessage(null);
                }}
                placeholder="Votre mot de passe"
                autoComplete="current-password"
                error={passwordError}
                entranceDelay={0.22}
              />

              {loginErrorMessage ? (
                <div
                  role="alert"
                  className="mb-4 rounded-xl border-[1.5px] border-[#C62828] bg-[#FEF2F2] dark:bg-[#450A0A]/40 px-3.5 py-3 text-[0.9375rem] leading-5 text-[#C62828] dark:text-[#FCA5A5]"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>{loginErrorMessage}</span>
                  </div>

                  {unconfirmedEmail ? (
                    <button
                      type="button"
                      disabled={isResending || resendCooldown > 0}
                      onClick={() => void handleResendUnconfirmedEmail()}
                      className="mt-3 inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#FF7900] px-3.5 py-2 text-[0.8125rem] font-bold text-[#FFFFFF] hover:bg-[#FF922E] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${isResending ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>
                        {resendCooldown > 0
                          ? `Renvoyer l'e-mail (${resendCooldown} s)`
                          : "Renvoyer l'e-mail de confirmation"}
                      </span>
                    </button>
                  ) : null}
                </div>
              ) : null}

              {noticeMessage ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="mb-4 flex items-start gap-2.5 rounded-xl border-[1.5px] border-[#FF7900] bg-[#FF7900]/[0.08] px-3.5 py-3 text-[0.9375rem] leading-5 text-[#000000] dark:text-[#FFFFFF]"
                >
                  {unconfirmedEmail ? (
                    <CheckCircle2
                      className="mt-0.5 h-5 w-5 shrink-0 text-[#FF7900]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Info
                      className="mt-0.5 h-5 w-5 shrink-0 text-[#FF7900]"
                      aria-hidden="true"
                    />
                  )}
                  <span>{noticeMessage}</span>
                </div>
              ) : null}

              <WebPrimaryButton
                label={t.auth.loginButton}
                disabled={!isValidEmail(email) || password.length === 0}
                loading={isLoading}
                entranceDelay={0.28}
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
