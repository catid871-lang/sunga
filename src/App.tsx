import React, { useEffect, useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import { CountryDialCode, DEFAULT_COUNTRY_CODE } from './data/countryCodes';
import {
  DEFAULT_DEMO_PROFILE,
  DEMO_CONVERSATIONS,
  DemoConversation,
  DemoProvider,
  ServiceCategoryId,
  UserProfileState,
} from './data/sungaMockData';
import {
  executeIsolatedLogin,
  formatPhoneDisplay,
  isLoginFormSubmittable,
  LoginValidationErrors,
  sanitizePhoneDigits,
  validateLoginFields,
} from './utils/authValidation';
import {
  appendDemoMessage,
  INITIAL_SEARCH_FILTERS,
  MainTabId,
  markConversationAsRead,
  openOrCreateProviderConversation,
  ProviderSearchFilters,
} from './utils/sungaLogic';
import { WebAuthInput } from './components/WebAuthInput';
import { WebBackgroundEffects } from './components/WebBackgroundEffects';
import { WebBrandHeader } from './components/WebBrandHeader';
import { WebGlassCard } from './components/WebGlassCard';
import { WebPrimaryButton } from './components/WebPrimaryButton';
import { WebRegisterScreen } from './components/WebRegisterScreen';
import { WebBottomNavigation } from './components/main/WebBottomNavigation';
import { WebChatScreen } from './components/main/WebChatScreen';
import { WebHomeScreen } from './components/main/WebHomeScreen';
import { WebProfileScreen } from './components/main/WebProfileScreen';
import { WebProviderDetailModal } from './components/main/WebProviderDetailModal';
import { WebSearchScreen } from './components/main/WebSearchScreen';
import { WebSettingsScreen } from './components/main/WebSettingsScreen';
import { SungaI18nProvider, useSungaI18n } from './i18n';
import { SungaThemeProvider, useSungaTheme } from './theme/ThemeContext';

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

function AppContent() {
  const { t, isRTL } = useSungaI18n();
  const { isDark } = useSungaTheme();
  const [activeRoute, setActiveRoute] = useState<AppRoute>(getInitialRoute);
  const [activeTab, setActiveTab] = useState<MainTabId>('home');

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

  const [selectedCountry, setSelectedCountry] = useState<CountryDialCode>(DEFAULT_COUNTRY_CODE);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<LoginValidationErrors>({});
  const [isLoading, setIsLoading] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfileState>(DEFAULT_DEMO_PROFILE);
  const [searchFilters, setSearchFilters] = useState<ProviderSearchFilters>(
    INITIAL_SEARCH_FILTERS,
  );
  const [conversations, setConversations] = useState<readonly DemoConversation[]>(
    DEMO_CONVERSATIONS,
  );
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<DemoProvider | null>(null);

  const unreadChatCount = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unreadCount, 0),
    [conversations],
  );

  const isSubmitEnabled = isLoginFormSubmittable(phoneNumber, password);

  const handlePhoneChange = (rawText: string) => {
    setPhoneNumber(formatPhoneDisplay(rawText, selectedCountry.maxDigits));
    if (errors.phone) {
      setErrors((prev) => ({ ...prev, phone: undefined }));
    }
    if (noticeMessage) {
      setNoticeMessage(null);
    }
  };

  const handlePasswordChange = (text: string) => {
    setPassword(text);
    if (errors.password) {
      setErrors((prev) => ({ ...prev, password: undefined }));
    }
    if (noticeMessage) {
      setNoticeMessage(null);
    }
  };

  const handleCountrySelect = (country: CountryDialCode) => {
    setSelectedCountry(country);
    setPhoneNumber((prev) => formatPhoneDisplay(prev, country.maxDigits));
    setErrors((prev) => ({ ...prev, phone: undefined }));
  };

  const navigateTo = (route: AppRoute) => {
    setActiveRoute(route);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  /**
   * Fonction isolée prête pour intégrer ultérieurement le véritable
   * système d'authentification SUNGA. Aucun mot de passe n'est stocké localement.
   */
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setNoticeMessage(null);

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

      setNoticeMessage(outcome.message);
      setProfile((prev) => ({
        ...prev,
        dialCode: selectedCountry.dialCode,
        phoneDigits: sanitizePhoneDigits(phoneNumber),
      }));
      setPassword('');
      setActiveTab('home');
      navigateTo('main');
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = () => {
    setNoticeMessage(
      'La récupération de mot de passe par SMS sera activée dans une prochaine phase.',
    );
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
            <WebHomeScreen
              firstName={profile.firstName}
              userCommune={profile.commune}
              userQuartier={profile.quartier}
              onSearchSubmit={handleHomeSearch}
              onSelectProvider={setSelectedProvider}
            />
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
              onSignOutToLogin={() => navigateTo('login')}
            />
          ) : null}

          {activeTab === 'settings' ? (
            <WebSettingsScreen onBackToLogin={() => navigateTo('login')} />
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

      {activeRoute === 'register' ? (
        <WebRegisterScreen
          onNavigateToLogin={() => navigateTo('login')}
          onRegisterDemoSuccess={(seed) => {
            setProfile((prev) => ({
              ...prev,
              accountType: seed.accountType,
              lastName: seed.lastName,
              middleName: seed.middleName,
              firstName: seed.firstName,
              dialCode: seed.dialCode,
              phoneDigits: seed.phoneDigits,
              commune: seed.commune,
              quartier: seed.quartier,
            }));
            setActiveTab('home');
            navigateTo('main');
          }}
        />
      ) : (
        <main className="relative z-10 mx-auto flex w-full max-w-[440px] flex-col items-center">
          {/* A. En-tête de marque */}
          <WebBrandHeader />

          {/* Carte blanche haute lisibilité */}
          <WebGlassCard>
            <form onSubmit={handleLogin} noValidate>
              {/* B. Titre principal */}
              <div className="mb-6 text-center">
                <h2 className="text-[1.75rem] font-bold leading-tight tracking-[0.01em] text-[#000000] dark:text-[#FFFFFF]">
                  {t.auth.loginTitle}
                </h2>
                <p className="mt-2 text-[1rem] font-normal leading-6 text-[#4D4D4D] dark:text-[#A6B2C8]">
                  {t.auth.loginSubtitle}
                </p>
              </div>

              {/* C. Champ numéro de téléphone */}
              <WebAuthInput
                label={t.auth.phoneLabel}
                isPhone
                selectedCountry={selectedCountry}
                onSelectCountry={handleCountrySelect}
                value={phoneNumber}
                onChange={handlePhoneChange}
                placeholder={selectedCountry.placeholder}
                autoComplete="tel-national"
                error={errors.phone}
                entranceDelay={0.2}
              />

              {/* D. Champ mot de passe */}
              <WebAuthInput
                label={t.auth.passwordLabel}
                isPassword
                value={password}
                onChange={handlePasswordChange}
                placeholder="••••••••"
                autoComplete="current-password"
                error={errors.password}
                entranceDelay={0.24}
              />

              {/* E. Mot de passe oublié */}
              <div className="-mt-1 mb-4 flex justify-end">
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  className="min-h-[44px] cursor-pointer px-1.5 text-[0.9375rem] font-bold text-[#FF7900] transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7900]"
                >
                  {t.auth.forgotPassword}
                </button>
              </div>

              {/* Message contextuel non trompeur */}
              {noticeMessage ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="mb-4 flex items-start gap-2.5 rounded-xl border-[1.5px] border-[#FF7900] bg-[#FF7900]/[0.08] px-3.5 py-3 text-[0.9375rem] leading-5 text-[#000000] dark:text-[#FFFFFF]"
                >
                  <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#FF7900]" aria-hidden="true" />
                  <span>{noticeMessage}</span>
                </div>
              ) : null}

              {/* F. Bouton de connexion */}
              <WebPrimaryButton
                label={t.auth.loginButton}
                disabled={!isSubmitEnabled}
                loading={isLoading}
                entranceDelay={0.28}
              />

              {/* G. Création de compte */}
              <div className="mt-5 flex flex-wrap items-center justify-center gap-x-1.5 text-center text-[0.9375rem] leading-6">
                <span className="text-[#4D4D4D] dark:text-[#A6B2C8]">{t.auth.noAccount}</span>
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
