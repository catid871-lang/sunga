import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  DEFAULT_DEMO_PROFILE,
  DEMO_CONVERSATIONS,
  DemoConversation,
  DemoProvider,
  ServiceCategoryId,
  UserProfileState,
} from '../data/sungaMockData';
import {
  buildRegistrationPayloadFromDraftOrUser,
  clearPendingRegistrationDraft,
  fetchSignedInProfileSnapshot,
  finalizeSungaRegistration,
  loadPendingRegistrationDraft,
  SignedInProfileSnapshot,
} from '../services/registrationService';
import {
  getActiveSupabaseSession,
  signOutSupabase,
  subscribeToSupabaseAuthChanges,
} from '../services/supabaseClient';
import {
  appendDemoMessage,
  INITIAL_SEARCH_FILTERS,
  MainTabId,
  markConversationAsRead,
  openOrCreateProviderConversation,
  ProviderSearchFilters,
} from '../utils/sungaLogic';
import { BackgroundEffects } from './components/BackgroundEffects';
import { BottomNavigation } from './components/BottomNavigation';
import { ProviderDetailModal } from './components/ProviderDetailModal';
import { LoginScreen } from './LoginScreen';
import { NativeRegisterSuccessSeed, RegisterScreen } from './RegisterScreen';
import { ChatScreen } from './screens/ChatScreen';
import { HomeScreen } from './screens/HomeScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { SearchScreen } from './screens/SearchScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { SungaI18nProvider, useSungaI18n } from '../i18n';
import { SungaThemeProvider } from '../theme/ThemeContext';
import { SUNGA_COLORS } from './theme/colors';

type RootFlow = 'login' | 'register' | 'main';

function hydrateNativeProfileFromSnapshot(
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

function buildNativeProfileFromSeed(
  prev: UserProfileState,
  seed: NativeRegisterSuccessSeed,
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
            availability: 'À définir ultérieurement',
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

const SungaAppContent: React.FC<{ initialFlow?: RootFlow }> = ({
  initialFlow = 'login',
}) => {
  const { setLanguage } = useSungaI18n();
  const [flow, setFlow] = useState<RootFlow>(initialFlow);
  const [activeTab, setActiveTab] = useState<MainTabId>('home');

  const [profile, setProfile] = useState<UserProfileState>(DEFAULT_DEMO_PROFILE);
  const [searchFilters, setSearchFilters] = useState<ProviderSearchFilters>(
    INITIAL_SEARCH_FILTERS,
  );
  const [conversations, setConversations] = useState<readonly DemoConversation[]>(
    DEMO_CONVERSATIONS,
  );
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<DemoProvider | null>(null);

  useEffect(() => {
    let mounted = true;

    const syncUser = async (
      userId: string,
      email: string,
      meta: Record<string, unknown>,
    ): Promise<'client' | 'provider'> => {
      let snap = await fetchSignedInProfileSnapshot(userId, email);
      if (!mounted) return 'client';

      if (!snap?.found) {
        const draft = loadPendingRegistrationDraft(email);
        const payload = buildRegistrationPayloadFromDraftOrUser({
          userId,
          email,
          userMetadata: meta,
          draft,
        });
        const finalized = await finalizeSungaRegistration(payload);
        if (finalized.success) {
          clearPendingRegistrationDraft();
          snap = await fetchSignedInProfileSnapshot(userId, email);
        }
      }

      if (!mounted) return 'client';

      if (snap?.found) {
        setProfile((prev) => hydrateNativeProfileFromSnapshot(prev, snap));
        void setLanguage(snap.preferredLanguage);
        return snap.accountType;
      }

      const fallbackRole = meta.account_type === 'provider' ? 'provider' : 'client';
      setProfile((prev) => ({
        ...prev,
        authUserId: userId,
        email: email || prev.email,
        accountType: fallbackRole,
        lastName: typeof meta.last_name === 'string' && meta.last_name ? meta.last_name : prev.lastName,
        middleName: typeof meta.middle_name === 'string' ? meta.middle_name : prev.middleName,
        firstName: typeof meta.first_name === 'string' && meta.first_name ? meta.first_name : prev.firstName,
        commune: typeof meta.commune === 'string' && meta.commune ? meta.commune : prev.commune,
        quartier: typeof meta.quartier === 'string' && meta.quartier ? meta.quartier : prev.quartier,
      }));
      return fallbackRole;
    };

    void getActiveSupabaseSession()
      .then(async (session) => {
        if (!mounted || !session?.user || !session.user.email_confirmed_at) return;
        const meta = (session.user.user_metadata ?? {}) as Record<string, unknown>;
        const role = await syncUser(session.user.id, session.user.email ?? '', meta);
        if (mounted) {
          setActiveTab(role === 'provider' ? 'profile' : 'home');
          setFlow('main');
        }
      })
      .catch(() => {});

    const unsubscribe = subscribeToSupabaseAuthChanges((event, session) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT' || !session?.user) {
        setProfile((prev) => ({ ...prev, authUserId: null }));
        return;
      }
      if (!session.user.email_confirmed_at) {
        return;
      }
      const meta = (session.user.user_metadata ?? {}) as Record<string, unknown>;
      void syncUser(session.user.id, session.user.email ?? '', meta).then((role) => {
        if (mounted) {
          setActiveTab(role === 'provider' ? 'profile' : 'home');
          setFlow('main');
        }
      });
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const unreadChatCount = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unreadCount, 0),
    [conversations],
  );

  const handleSignOut = async () => {
    await signOutSupabase();
    setProfile((prev) => ({ ...prev, authUserId: null }));
    setFlow('login');
  };

  if (flow === 'login') {
    return (
      <LoginScreen
        onNavigateToRegister={() => setFlow('register')}
        onAuthSuccess={(user) => {
          if (!user.email_confirmed_at) return;
          const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
          void fetchSignedInProfileSnapshot(user.id, user.email ?? '').then(
            async (snap) => {
              if (!snap?.found) {
                const draft = loadPendingRegistrationDraft(user.email ?? '');
                const payload = buildRegistrationPayloadFromDraftOrUser({
                  userId: user.id,
                  email: user.email ?? '',
                  userMetadata: meta,
                  draft,
                });
                const res = await finalizeSungaRegistration(payload);
                if (res.success) {
                  clearPendingRegistrationDraft();
                  snap = await fetchSignedInProfileSnapshot(user.id, user.email ?? '');
                }
              }

              if (snap?.found) {
                setProfile((prev) => hydrateNativeProfileFromSnapshot(prev, snap));
                void setLanguage(snap.preferredLanguage);
                setActiveTab(snap.accountType === 'provider' ? 'profile' : 'home');
              } else {
                const role = meta.account_type === 'provider' ? 'provider' : 'client';
                setProfile((prev) => ({
                  ...prev,
                  authUserId: user.id,
                  email: user.email ?? prev.email,
                  accountType: role,
                  lastName:
                    typeof meta.last_name === 'string' && meta.last_name
                      ? meta.last_name
                      : prev.lastName,
                  middleName:
                    typeof meta.middle_name === 'string'
                      ? meta.middle_name
                      : prev.middleName,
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
                }));
                setActiveTab(role === 'provider' ? 'profile' : 'home');
              }
              setFlow('main');
            },
          );
        }}
      />
    );
  }

  if (flow === 'register') {
    return (
      <RegisterScreen
        onNavigateToLogin={() => setFlow('login')}
        onRegisterSuccess={(seed) => {
          setProfile((prev) => buildNativeProfileFromSeed(prev, seed));
          void setLanguage(seed.preferredLanguage);
          // Redirection selon le rôle : Client -> Accueil ; Prestataire -> Espace Profil professionnel
          setActiveTab(seed.accountType === 'provider' ? 'profile' : 'home');
          setFlow('main');
        }}
      />
    );
  }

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

  return (
    <View style={styles.root}>
      <BackgroundEffects />

      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <View style={styles.content}>
          {activeTab === 'home' ? (
            <HomeScreen
              firstName={profile.firstName}
              userCommune={profile.commune}
              userQuartier={profile.quartier}
              onSearchSubmit={handleHomeSearch}
              onSelectProvider={setSelectedProvider}
            />
          ) : null}

          {activeTab === 'search' ? (
            <SearchScreen
              filters={searchFilters}
              onChangeFilters={setSearchFilters}
              onSelectProvider={setSelectedProvider}
            />
          ) : null}

          {activeTab === 'chat' ? (
            <ChatScreen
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
            <ProfileScreen
              profile={profile}
              onUpdateProfile={setProfile}
              onSignOutToLogin={() => void handleSignOut()}
            />
          ) : null}

          {activeTab === 'settings' ? (
            <SettingsScreen onBackToLogin={() => void handleSignOut()} />
          ) : null}
        </View>
      </SafeAreaView>

      {activeTab === 'chat' && activeConversationId ? null : (
        <BottomNavigation
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setActiveTab(tab);
          }}
          unreadChatCount={unreadChatCount}
        />
      )}

      <ProviderDetailModal
        provider={selectedProvider}
        onClose={() => setSelectedProvider(null)}
        onStartChat={handleStartChatWithProvider}
      />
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
  content: {
    flex: 1,
  },
});

export const SungaApp: React.FC<{ initialFlow?: RootFlow }> = (props) => (
  <SungaI18nProvider>
    <SungaThemeProvider>
      <SungaAppContent {...props} />
    </SungaThemeProvider>
  </SungaI18nProvider>
);

export default SungaApp;
