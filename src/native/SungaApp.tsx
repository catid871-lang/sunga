import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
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
  clearPendingRegistrationDraft,
  isProfileFinalizationInFlight,
  loadPendingRegistrationDraft,
  persistPreferredLanguageToSupabase,
  resolveAuthenticatedAccountRegistration,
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
  const { setLanguage, registerRemoteSyncHandler } = useSungaI18n();
  const [flow, setFlow] = useState<RootFlow>(initialFlow);
  const [activeTab, setActiveTab] = useState<MainTabId>('home');

  const [profile, setProfile] = useState<UserProfileState>(DEFAULT_DEMO_PROFILE);
  const profileSyncRef = useRef<{ authUserId?: string | null; isVisitor?: boolean }>({
    authUserId: profile.authUserId,
    isVisitor: profile.isVisitor,
  });
  useEffect(() => {
    profileSyncRef.current = {
      authUserId: profile.authUserId,
      isVisitor: profile.isVisitor,
    };
  }, [profile.authUserId, profile.isVisitor]);
  useEffect(() => {
    registerRemoteSyncHandler(async (code) => {
      setProfile((prev) =>
        prev.preferredLanguage === code ? prev : { ...prev, preferredLanguage: code },
      );
      const { authUserId, isVisitor } = profileSyncRef.current;
      if (authUserId && !isVisitor) {
        await persistPreferredLanguageToSupabase(authUserId, code);
      }
    });
    return () => registerRemoteSyncHandler(null);
  }, [registerRemoteSyncHandler]);
  const [searchFilters, setSearchFilters] = useState<ProviderSearchFilters>(
    INITIAL_SEARCH_FILTERS,
  );
  const [conversations, setConversations] = useState<readonly DemoConversation[]>(
    DEMO_CONVERSATIONS,
  );
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<DemoProvider | null>(null);
  const [isResolvingProfile, setIsResolvingProfile] = useState(false);
  const [profileResolutionError, setProfileResolutionError] = useState<string | null>(null);
  const activeFlowRef = useRef<RootFlow>(initialFlow);
  const isAuthRecoveryInProgressRef = useRef(false);
  const pendingRetryUserRef = useRef<{
    userId: string;
    email: string;
    meta: Record<string, unknown>;
  } | null>(null);

  useEffect(() => {
    activeFlowRef.current = flow;
  }, [flow]);

  const resolveNativeAuthenticatedUser = useCallback(
    async (
      userId: string,
      email: string,
      meta: Record<string, unknown>,
      options?: { isMounted?: () => boolean },
    ): Promise<'client' | 'provider' | null> => {
      if (isAuthRecoveryInProgressRef.current) return null;
      isAuthRecoveryInProgressRef.current = true;
      pendingRetryUserRef.current = { userId, email, meta };
      if (!options?.isMounted || options.isMounted()) {
        setIsResolvingProfile(true);
        setProfileResolutionError(null);
      }
      try {
        const draft = loadPendingRegistrationDraft(email);
        const res = await resolveAuthenticatedAccountRegistration({
          userId,
          email,
          userMetadata: meta,
          draft,
          clearDraftOnSuccess: clearPendingRegistrationDraft,
        });

        if (options?.isMounted && !options.isMounted()) return null;

        if (res.status === 'ready' && res.snapshot) {
          setProfile((prev) => hydrateNativeProfileFromSnapshot(prev, res.snapshot!));
          void setLanguage(res.snapshot.preferredLanguage, { skipRemoteSync: true });
          setProfileResolutionError(null);
          return res.snapshot.accountType;
        }

        // Ne jamais basculer silencieusement sur user_metadata ni entrer en mode dégradé sans profil DB
        setProfileResolutionError(
          res.errorMessage ||
            'Impossible de charger ou de finaliser votre fiche SUNGA depuis Supabase.',
        );
        return null;
      } finally {
        isAuthRecoveryInProgressRef.current = false;
        if (!options?.isMounted || options.isMounted()) {
          setIsResolvingProfile(false);
        }
      }
    },
    [setLanguage],
  );

  useEffect(() => {
    let mounted = true;
    const isMounted = () => mounted;

    void getActiveSupabaseSession()
      .then(async (session) => {
        if (!mounted || !session?.user || !session.user.email_confirmed_at) return;
        if (activeFlowRef.current === 'register' || isProfileFinalizationInFlight()) {
          return;
        }
        const meta = (session.user.user_metadata ?? {}) as Record<string, unknown>;
        const role = await resolveNativeAuthenticatedUser(
          session.user.id,
          session.user.email ?? '',
          meta,
          { isMounted },
        );
        if (mounted && role) {
          setActiveTab(role === 'provider' ? 'profile' : 'home');
          setFlow('main');
        }
      })
      .catch(() => {});

    const unsubscribe = subscribeToSupabaseAuthChanges((event, session) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT' || !session?.user) {
        pendingRetryUserRef.current = null;
        setProfileResolutionError(null);
        setIsResolvingProfile(false);
        setProfile((prev) => ({ ...prev, authUserId: null }));
        return;
      }
      if (!session.user.email_confirmed_at) {
        return;
      }
      if (
        activeFlowRef.current === 'register' ||
        isProfileFinalizationInFlight() ||
        isAuthRecoveryInProgressRef.current
      ) {
        return;
      }
      const meta = (session.user.user_metadata ?? {}) as Record<string, unknown>;
      void resolveNativeAuthenticatedUser(
        session.user.id,
        session.user.email ?? '',
        meta,
        { isMounted },
      ).then((role) => {
        if (mounted && role) {
          setActiveTab(role === 'provider' ? 'profile' : 'home');
          setFlow('main');
        }
      });
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [resolveNativeAuthenticatedUser]);

  const unreadChatCount = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unreadCount, 0),
    [conversations],
  );

  const handleSignOut = async () => {
    await signOutSupabase();
    pendingRetryUserRef.current = null;
    setProfileResolutionError(null);
    setIsResolvingProfile(false);
    setProfile((prev) => ({ ...prev, authUserId: null }));
    setFlow('login');
  };

  const handleRetryProfileResolution = async () => {
    const target = pendingRetryUserRef.current;
    if (!target) {
      const session = await getActiveSupabaseSession().catch(() => null);
      if (!session?.user) {
        setProfileResolutionError(
          'Session expirée. Reconnectez-vous pour charger votre profil.',
        );
        return;
      }
      const role = await resolveNativeAuthenticatedUser(
        session.user.id,
        session.user.email ?? '',
        (session.user.user_metadata ?? {}) as Record<string, unknown>,
      );
      if (role) {
        setActiveTab(role === 'provider' ? 'profile' : 'home');
        setFlow('main');
      }
      return;
    }

    const role = await resolveNativeAuthenticatedUser(
      target.userId,
      target.email,
      target.meta,
    );
    if (role) {
      setActiveTab(role === 'provider' ? 'profile' : 'home');
      setFlow('main');
    }
  };

  if (isResolvingProfile || profileResolutionError) {
    return (
      <View style={styles.root}>
        <BackgroundEffects />
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.recoveryWrap}>
            <View style={styles.recoveryCard}>
              {isResolvingProfile ? (
                <>
                  <ActivityIndicator size="large" color={SUNGA_COLORS.orangePrimary} />
                  <Text style={styles.recoveryTitle}>
                    Vérification de votre compte SUNGA…
                  </Text>
                  <Text style={styles.recoveryBody}>
                    Synchronisation de votre profil et de vos accès en cours.
                  </Text>
                </>
              ) : (
                <>
                  <Text style={styles.recoveryTitle}>
                    Profil en attente de synchronisation
                  </Text>
                  <Text style={styles.recoveryBody}>
                    {profileResolutionError}
                  </Text>
                  <Pressable
                    onPress={() => void handleRetryProfileResolution()}
                    style={styles.retryButton}
                  >
                    <Text style={styles.retryButtonText}>Réessayer</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void handleSignOut()}
                    style={styles.signOutButton}
                  >
                    <Text style={styles.signOutButtonText}>Se déconnecter</Text>
                  </Pressable>
                </>
              )}
            </View>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  if (flow === 'login') {
    return (
      <LoginScreen
        onNavigateToRegister={() => setFlow('register')}
        onAuthSuccess={(user) => {
          if (!user.email_confirmed_at) return;
          const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
          void resolveNativeAuthenticatedUser(
            user.id,
            user.email ?? '',
            meta,
          ).then((role) => {
            if (role) {
              setActiveTab(role === 'provider' ? 'profile' : 'home');
              setFlow('main');
            }
          });
        }}
      />
    );
  }

  if (flow === 'register') {
    return (
      <RegisterScreen
        onNavigateToLogin={() => setFlow('login')}
        onRegisterSuccess={(seed) => {
          setProfileResolutionError(null);
          setProfile((prev) => buildNativeProfileFromSeed(prev, seed));
          void setLanguage(seed.preferredLanguage, { skipRemoteSync: true });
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
  recoveryWrap: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  recoveryCard: {
    backgroundColor: SUNGA_COLORS.white,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  recoveryTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: SUNGA_COLORS.textPrimary,
    textAlign: 'center',
  },
  recoveryBody: {
    fontSize: 14,
    lineHeight: 20,
    color: SUNGA_COLORS.textSecondary,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 6,
    width: '100%',
    height: 46,
    borderRadius: 12,
    backgroundColor: SUNGA_COLORS.orangePrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: SUNGA_COLORS.white,
  },
  signOutButton: {
    width: '100%',
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: SUNGA_COLORS.textPrimary,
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
