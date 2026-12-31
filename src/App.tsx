import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, RefreshCw } from 'lucide-react';
import { User } from '@supabase/supabase-js';
import {
  DemoConversation,
  DemoProvider,
  EMPTY_USER_PROFILE,
  ServiceCategoryId,
  UserProfileState,
} from './data/sungaMockData';
import {
  clearPendingRegistrationDraft,
  fetchSignedInProfileSnapshot,
  isProfileFinalizationInFlight,
  loadPendingRegistrationDraft,
  persistPreferredLanguageToSupabase,
  resolveAuthenticatedAccountRegistration,
  SignedInProfileSnapshot,
} from './services/registrationService';
import {
  AUTH_CALLBACK_PATH,
  getActiveSupabaseSession,
  getAuthCallbackRedirectUrl,
  getSupabaseClient,
  isSupabaseConfigured,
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
  addLocalClientReview,
  appendDemoMessage,
  applyLocalArchivedPreferences,
  archiveConversation,
  deleteConversation,
  INITIAL_SEARCH_FILTERS,
  LocalClientReview,
  markConversationAsRead,
  openOrCreateProviderConversation,
  persistLocalArchivedConversationPreference,
  ProviderSearchFilters,
  toggleConversationMute,
  toggleFavoriteProviderId,
} from './utils/sungaLogic';
import {
  applyMessageTranslationRealtimeEvent,
  applyRealtimeChatEventToConversations,
  CHAT_REALTIME_PUBLICATION_CONFIRMED,
  ChatAttachment,
  ChatRealtimeClientLike,
  ChatReplyPreview,
  createChatApplicationService,
  createSupabaseChatAdapter,
  createSupabaseChatRealtimeAdapter,
  createSungaPulseRegistry,
  isSafePreviewableImageAttachment,
  isSafePreviewableVideoAttachment,
  isValidChatAttachmentObjectPath,
  mergeMessageTranslations,
  mergePaginatedMessages,
  MessageTranslationMap,
  normalizeTargetLanguage,
  SendMessageInput,
  SupabaseChatClientLike,
  SungaGuardSendOutcome,
  SungaGuardSuspensionInfo,
  SungaPulseActivity,
  SungaPulsePeerState,
} from './chat';
import { QrResolvedProfile } from './qr';
import { PublicProfileRouteView } from './components/profile/PublicProfileRouteView';
import { parsePublicProfilePath } from './services/publicProfileShareService';
import { WebAuthCallbackScreen } from './components/auth/WebAuthCallbackScreen';
import { WebAuthInput } from './components/WebAuthInput';
import { WebBrandHeader } from './components/WebBrandHeader';
import { WebPrimaryButton } from './components/WebPrimaryButton';
import { SungaFadeIn, SungaLoader } from './components/SungaLoader';
import { SungaSplashScreen } from './components/SungaSplashScreen';
import {
  RegisterSuccessSeed,
  WebRegisterScreen,
} from './components/WebRegisterScreen';
import { MissionProvider, useMissions } from './missions/MissionContext';
import {
  createSupabaseMissionAdapter,
  SupabaseMissionParticipantProfileRow,
  SupabaseMissionRow,
} from './missions/supabaseMissionAdapter';
import { getUiChromeCopy, SungaI18nProvider, useSungaI18n } from './i18n';
import { SungaThemeProvider } from './theme/ThemeContext';
import { ClientLayout } from './spaces/client/ClientLayout';
import { ClientRouteId } from './spaces/client/ClientRoutes';
import {
  guardedCreateClientMission,
  updateClientPersonalProfile,
} from './spaces/client/ClientServices';
import { ProviderLayout } from './spaces/provider/ProviderLayout';
import { ProviderRouteId } from './spaces/provider/ProviderRoutes';
import { NotificationsProvider } from './notifications';
import { ProfileResolutionErrorScreen } from './spaces/shared/ProfileResolutionErrorScreen';
import { RoleLoadingScreen } from './spaces/shared/RoleLoadingScreen';
import {
  resolveAuthoritativeRoleFromSnapshot,
  resolveEffectiveSpaceRole,
  RoleResolutionPhase,
} from './spaces/shared/roleAccess';
import {
  classifySystemError,
  SungaErrorBoundary,
  SungaSystemStateScreen,
  SystemStateProvider,
  useSystemState,
} from './systemStates';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  clearAccountMediaBlobs,
  clearAccountOfflineData,
  normalizeAccountScope,
  SungaOfflineStatusBar,
  sungaQueryClient,
  switchOfflineAccountScope,
} from './offline';

type AppRoute =
  | 'login'
  | 'register'
  | 'auth_callback'
  | 'public_profile'
  | 'main'
  | 'not_found';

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
    if (parsePublicProfilePath(cleanPath)) {
      return 'public_profile';
    }
    if (
      cleanPath !== '' &&
      cleanPath !== '/' &&
      cleanPath !== '/index.html'
    ) {
      return 'not_found';
    }
  }
  return 'login';
}

function hydrateProfileFromDbSnapshot(
  prev: UserProfileState,
  snap: SignedInProfileSnapshot,
): UserProfileState {
  const p = snap.providerProfile;
  const indicativeRates =
    p && (p.minPrice !== null || p.maxPrice !== null)
      ? `${p.minPrice ?? 0} – ${p.maxPrice ?? p.minPrice ?? 0} ${p.currency}`
      : '';

  return {
    ...prev,
    authUserId: snap.authUserId,
    email: snap.email || '',
    preferredLanguage: snap.preferredLanguage,
    avatarPath: snap.avatarPath,
    avatarPublicUrl: snap.avatarPublicUrl,
    accountType: snap.accountType,
    firstName: snap.firstName || '',
    lastName: snap.lastName || '',
    commune: snap.commune || '',
    quartier: snap.quartier || '',
    joinedDemoDate: '',
    providerDetails: p
      ? {
          displayName: p.displayName,
          mainProfession: '',
          skills: '',
          description: p.bio ?? '',
          yearsExperience:
            p.yearsExperience !== null ? `${p.yearsExperience} ans` : '',
          indicativeRates,
          minPrice: p.minPrice,
          maxPrice: p.maxPrice,
          currency: p.currency,
          interventionZone: '',
          availability: '',
          videoDemoLabel: '',
          portfolioLabels: [],
          publishedServices: [],
          isVisible: p.isVisible,
          accountStatus: p.accountStatus,
          verificationBadgeStatus: p.verificationBadgeStatus,
          isVerifiedDemo: p.verificationBadgeStatus === 'verified',
          promotionStatus: 'none',
          promotionStartDate: '',
          promotionEndDate: '',
          promotionMediaUrl: undefined,
        }
      : {
          displayName: '',
          mainProfession: '',
          skills: '',
          yearsExperience: '',
          description: '',
          indicativeRates: '',
          minPrice: null,
          maxPrice: null,
          currency: 'CDF',
          interventionZone: '',
          availability: '',
          videoDemoLabel: '',
          portfolioLabels: [],
          publishedServices: [],
          isVerifiedDemo: false,
          isVisible: true,
          accountStatus: 'active',
          verificationBadgeStatus: 'unverified',
          promotionStatus: 'none',
          promotionStartDate: '',
          promotionEndDate: '',
          promotionMediaUrl: undefined,
        },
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
  const { language, t, isRTL, setLanguage, registerRemoteSyncHandler } = useSungaI18n();
  const { showState, clearState } = useSystemState();
  const {
    missions,
    actionableCountForActiveRole,
    createMission,
    setActiveRole,
    resetDemoMissions: reloadMissions,
    toastMessage,
    clearToast,
  } = useMissions();
  const [activeRoute, setActiveRoute] = useState<AppRoute>(getInitialRoute);
  const activeRouteRef = useRef<AppRoute>(activeRoute);
  activeRouteRef.current = activeRoute;
  const getCurrentRoute = (): AppRoute => activeRouteRef.current;
  const isAuthRecoveryInProgressRef = useRef(false);
  const isExplicitSignOutRef = useRef(false);

  const [roleResolutionPhase, setRoleResolutionPhase] = useState<RoleResolutionPhase>(() => {
    const initial = getInitialRoute();
    if (initial === 'main') {
      return isSupabaseConfigured() ? 'resolving_role' : 'resolved';
    }
    return 'unauthenticated';
  });
  const [authoritativeDbRole, setAuthoritativeDbRole] = useState<AccountType | null>(null);
  const [profileResolutionError, setProfileResolutionError] = useState<string | null>(null);
  const [isRetryingProfile, setIsRetryingProfile] = useState(false);

  const [clientRoute, setClientRoute] = useState<ClientRouteId>('home');
  const [providerRoute, setProviderRoute] = useState<ProviderRouteId>('dashboard');
  const [isMissionsOpen, setIsMissionsOpen] = useState(false);
  const [pendingOpenMissionId, setPendingOpenMissionId] = useState<string | null>(null);
  const [missionRequestProvider, setMissionRequestProvider] = useState<DemoProvider | null>(null);
  const [showProviderSetupAssistant, setShowProviderSetupAssistant] =
    useState(false);
  const [registrationWarnings, setRegistrationWarnings] = useState<
    readonly string[]
  >([]);

  // Connexion e-mail + mot de passe
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [passwordError, setPasswordError] = useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [logoutToast, setLogoutToast] = useState<string | null>(null);
  const [loginErrorMessage, setLoginErrorMessage] = useState<string | null>(null);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isResending, setIsResending] = useState(false);

  useEffect(() => {
    if (!logoutToast) return;
    const timer = window.setTimeout(() => setLogoutToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [logoutToast]);

  const [profile, setProfile] = useState<UserProfileState>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('visitor') === '1') {
        return { ...EMPTY_USER_PROFILE, isVisitor: true };
      }
    }
    return EMPTY_USER_PROFILE;
  });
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

  const previousOfflineScopeRef = useRef<string | null>(null);
  useEffect(() => {
    const nextScope = normalizeAccountScope(profile.authUserId);
    const prevScope = previousOfflineScopeRef.current;
    if (prevScope !== nextScope) {
      previousOfflineScopeRef.current = nextScope;
      void switchOfflineAccountScope({
        queryClient: sungaQueryClient,
        previousUserId: prevScope,
        nextUserId: nextScope,
        wipePreviousAccountData: false,
      });
    }
  }, [profile.authUserId]);

  useEffect(() => {
    void reloadMissions();
  }, [profile.authUserId, reloadMissions]);

  useEffect(() => {
    registerRemoteSyncHandler(async (code) => {
      setProfile((prev) =>
        prev.preferredLanguage === code ? prev : { ...prev, preferredLanguage: code },
      );
      const { authUserId, isVisitor } = profileSyncRef.current;
      if (authUserId && !isVisitor) {
        const res = await persistPreferredLanguageToSupabase(authUserId, code);
        return {
          savedLocally: true,
          syncedToServer: res.success,
          error: res.error,
        };
      }
      return {
        savedLocally: true,
        syncedToServer: false,
        error: 'non_authenticated',
      };
    });
    return () => registerRemoteSyncHandler(null);
  }, [registerRemoteSyncHandler]);
  const [favoriteProviderIds, setFavoriteProviderIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('@sunga_client_favorites_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [clientReviews, setClientReviews] = useState<LocalClientReview[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('@sunga_client_reviews_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [searchFilters, setSearchFilters] = useState<ProviderSearchFilters>(
    INITIAL_SEARCH_FILTERS,
  );
  const isSupabaseSessionActive = Boolean(profile.authUserId && isSupabaseConfigured());
  const effectiveRole = useMemo(
    () =>
      resolveEffectiveSpaceRole({
        profile,
        isSupabaseSessionActive,
        authoritativeDbRole,
      }),
    [profile, isSupabaseSessionActive, authoritativeDbRole],
  );

  useEffect(() => {
    if (effectiveRole === 'provider') {
      setActiveRole('provider');
    } else {
      setActiveRole('client');
    }
  }, [effectiveRole, setActiveRole]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (activeRoute === 'login') {
      document.title = `SUNGA — ${t.auth.loginButton}`;
    } else if (activeRoute === 'register') {
      document.title = `SUNGA — ${t.auth.registerTitle}`;
    } else if (activeRoute === 'auth_callback') {
      document.title = 'SUNGA — Confirmation de votre adresse e-mail';
    } else if (roleResolutionPhase === 'resolving_role') {
      document.title = 'SUNGA — Vérification du compte';
    } else if (roleResolutionPhase === 'profile_error' || !effectiveRole) {
      document.title = 'SUNGA — Profil inaccessible';
    } else if (effectiveRole === 'provider') {
      const providerTitles: Record<ProviderRouteId, string> = {
        dashboard: 'Tableau de bord pro',
        notifications: 'Notifications',
        services: 'Prestations & tarifs',
        missions: 'Missions pro',
        chat: t.nav.chat,
        profile: 'Profil prestataire',
        settings: t.nav.settings,
        cayo_ai: 'Cayo AI',
      };
      document.title = `SUNGA Prestataire — ${providerTitles[providerRoute]}`;
    } else {
      const navLabel = (t.nav as Record<string, string>)[clientRoute] ?? 'SUNGA';
      document.title = `SUNGA — ${navLabel}`;
    }
  }, [
    activeRoute,
    roleResolutionPhase,
    effectiveRole,
    providerRoute,
    clientRoute,
    isMissionsOpen,
    t,
  ]);

  const isRemoteChatMode = isSupabaseSessionActive;
  const remoteChatService = useMemo(() => {
    const adapter = createSupabaseChatAdapter(() => {
      const client = getSupabaseClient();
      return client ? (client as unknown as SupabaseChatClientLike) : null;
    });
    const realtimeAdapter = createSupabaseChatRealtimeAdapter(
      () => {
        const client = getSupabaseClient();
        return client ? (client as unknown as ChatRealtimeClientLike) : null;
      },
      { isPublicationVerified: CHAT_REALTIME_PUBLICATION_CONFIRMED },
    );
    return createChatApplicationService(adapter, realtimeAdapter);
  }, []);

  const [conversations, setConversations] = useState<readonly DemoConversation[]>([]);
  const [chatLoaded, setChatLoaded] = useState(false);
  const [chatLoadError, setChatLoadError] = useState<string | null>(null);
  const [chatActionError, setChatActionError] = useState<string | null>(null);
  const [chatPaginationByConv, setChatPaginationByConv] = useState<
    Record<string, { hasMore: boolean; nextCursor: string | null; isLoading: boolean }>
  >({});
  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    null,
  );
  const [messageTranslations, setMessageTranslations] =
    useState<MessageTranslationMap>({});
  const [messagingSuspension, setMessagingSuspension] =
    useState<SungaGuardSuspensionInfo | null>(null);
  const sungaPulseRegistry = useMemo(() => createSungaPulseRegistry(), []);
  const [pulseByConversationId, setPulseByConversationId] = useState<
    Readonly<Record<string, SungaPulseActivity>>
  >({});
  const handlePeerPulseChange = useCallback(
    (conversationId: string, peerState: SungaPulsePeerState | null) => {
      sungaPulseRegistry.setConversationState(conversationId, peerState);
    },
    [sungaPulseRegistry],
  );
  useEffect(() => {
    setPulseByConversationId(sungaPulseRegistry.getSnapshot());
    return sungaPulseRegistry.subscribe((snapshot) => {
      setPulseByConversationId(snapshot);
    });
  }, [sungaPulseRegistry]);
  useEffect(() => {
    sungaPulseRegistry.clearAll();
  }, [profile.authUserId, sungaPulseRegistry]);
  useEffect(() => {
    if (Object.keys(pulseByConversationId).length === 0) return;
    const timer = window.setInterval(() => {
      const next = sungaPulseRegistry.getSnapshot();
      setPulseByConversationId((prev) => {
        const prevKeys = Object.keys(prev);
        const nextKeys = Object.keys(next);
        if (
          prevKeys.length === nextKeys.length &&
          nextKeys.every((key) => prev[key] === next[key])
        ) {
          return prev;
        }
        return next;
      });
    }, 1500);
    return () => window.clearInterval(timer);
  }, [pulseByConversationId, sungaPulseRegistry]);
  const [selectedProvider, setSelectedProvider] = useState<DemoProvider | null>(
    null,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        '@sunga_client_favorites_v1',
        JSON.stringify(favoriteProviderIds),
      );
    } catch {
      // Ignorer si stockage indisponible
    }
  }, [favoriteProviderIds]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        '@sunga_client_reviews_v1',
        JSON.stringify(clientReviews),
      );
    } catch {
      // Ignorer si stockage indisponible
    }
  }, [clientReviews]);

  const lastRemoteSyncRef = useRef<number>(0);

  const reloadConversations = async () => {
    setChatLoaded(false);
    setChatLoadError(null);
    setChatActionError(null);
    if (isRemoteChatMode && profile.authUserId) {
      const res = await remoteChatService.loadConversations({
        currentUserId: profile.authUserId,
      });
      if (res.success && res.data) {
        lastRemoteSyncRef.current = Date.now();
        setConversations(applyLocalArchivedPreferences(res.data, profile.authUserId));
      } else {
        setConversations([]);
        setChatLoadError(res.error || 'Impossible de charger vos conversations.');
      }
      setChatLoaded(true);
      return;
    }

    setConversations([]);
    setChatLoaded(true);
  };

  useEffect(() => {
    let active = true;
    setChatLoaded(false);
    setChatLoadError(null);

    if (isRemoteChatMode && profile.authUserId) {
      void remoteChatService
        .loadConversations({ currentUserId: profile.authUserId })
        .then((res) => {
          if (!active) return;
          if (res.success && res.data) {
            lastRemoteSyncRef.current = Date.now();
            setConversations(applyLocalArchivedPreferences(res.data, profile.authUserId));
          } else {
            setConversations([]);
            setChatLoadError(res.error || 'Impossible de charger vos conversations.');
          }
          setChatLoaded(true);
        });
    } else {
      setConversations([]);
      setChatLoaded(true);
    }

    return () => {
      active = false;
    };
  }, [isRemoteChatMode, profile.authUserId, remoteChatService]);

  const isChatRouteActive =
    effectiveRole === 'provider' ? providerRoute === 'chat' : clientRoute === 'chat';

  // Actualise silencieusement la liste à l'ouverture de l'onglet Messages (ex. nouveau message ou fil créé par l'autre compte)
  useEffect(() => {
    if (
      activeRoute !== 'main' ||
      !isChatRouteActive ||
      activeConversationId !== null ||
      !isRemoteChatMode ||
      !profile.authUserId ||
      !chatLoaded
    ) {
      return;
    }
    if (Date.now() - lastRemoteSyncRef.current < 1500) {
      return;
    }
    let active = true;
    void remoteChatService
      .loadConversations({ currentUserId: profile.authUserId })
      .then((res) => {
        if (!active) return;
        if (res.success && res.data) {
          lastRemoteSyncRef.current = Date.now();
          setConversations(applyLocalArchivedPreferences(res.data, profile.authUserId));
          setChatLoadError(null);
        } else if (res.error) {
          setChatActionError(res.error);
        }
      });
    return () => {
      active = false;
    };
  }, [
    activeRoute,
    isChatRouteActive,
    activeConversationId,
    isRemoteChatMode,
    profile.authUserId,
    chatLoaded,
    remoteChatService,
  ]);

  useEffect(() => {
    const currentUserId = profile.authUserId;
    if (!isRemoteChatMode || !currentUserId || !activeConversationId) {
      return;
    }

    let disposed = false;
    const handle = remoteChatService.subscribeToConversation({
      conversationId: activeConversationId,
      onStatusChange: (status, detail) => {
        if (disposed) return;
        if (status === 'error') {
          setChatActionError(
            detail || 'Connexion temps réel interrompue avec Supabase Realtime.',
          );
        }
      },
      onEvent: (event) => {
        if (disposed) return;
        setConversations((prev) =>
          applyRealtimeChatEventToConversations(prev, event, currentUserId),
        );

        if (
          event.table === 'messages' &&
          event.eventType === 'INSERT' &&
          event.record.sender_id !== currentUserId &&
          !event.record.deleted_at
        ) {
          void remoteChatService
            .markConversationAsRead({
              conversationId: activeConversationId,
              userId: currentUserId,
            })
            .then((res) => {
              if (disposed || !res.success || !res.data) return;
              const readAt = res.data.lastReadAt;
              setConversations((prev) =>
                prev.map((c) =>
                  c.id === activeConversationId
                    ? { ...c, unreadCount: 0, lastReadAt: readAt }
                    : c,
                ),
              );
            });
        }

        if (
          event.table === 'message_attachments' &&
          (event.eventType === 'INSERT' || event.eventType === 'UPDATE') &&
          isValidChatAttachmentObjectPath(
            event.record.object_path,
            activeConversationId,
          )
        ) {
          const attId = event.record.id;
          void remoteChatService
            .getAttachmentSignedUrl({
              objectPath: event.record.object_path,
              conversationId: activeConversationId,
            })
            .then((res) => {
              if (disposed || !res.success || !res.data) return;
              const { signedUrl, expiresAt } = res.data;
              setConversations((prev) =>
                prev.map((conv) =>
                  conv.id !== activeConversationId
                    ? conv
                    : {
                        ...conv,
                        messages: conv.messages.map((msg) => ({
                          ...msg,
                          attachments: msg.attachments?.map((att) =>
                            att.id === attId
                              ? {
                                  ...att,
                                  signedUrl,
                                  signedUrlExpiresAt: expiresAt,
                                  previewUrl:
                                    isSafePreviewableImageAttachment(att) ||
                                    isSafePreviewableVideoAttachment(att) ||
                                    att.kind === 'audio'
                                      ? signedUrl
                                      : undefined,
                                }
                              : att,
                          ),
                        })),
                      },
                ),
              );
            });
        }
      },
    });

    return () => {
      disposed = true;
      handle.unsubscribe();
    };
  }, [isRemoteChatMode, profile.authUserId, activeConversationId, remoteChatService]);

  // SUNGA LINGUA : langue cible = langue préférée du destinataire connecté.
  const recipientTargetLanguage = useMemo(
    () => normalizeTargetLanguage(profile.preferredLanguage || language),
    [profile.preferredLanguage, language],
  );

  // Charge les traductions réelles existantes pour la conversation ouverte (aucune simulation).
  const activeConversationMessageIdsKey = useMemo(() => {
    if (!activeConversationId) return '';
    const conv = conversations.find((c) => c.id === activeConversationId);
    if (!conv || conv.messages.length === 0) return '';
    return conv.messages.map((m) => m.id).join(',');
  }, [conversations, activeConversationId]);

  useEffect(() => {
    const currentUserId = profile.authUserId;
    if (!isRemoteChatMode || !currentUserId || !activeConversationMessageIdsKey) {
      return;
    }
    const messageIds = activeConversationMessageIdsKey.split(',').filter(Boolean);
    let cancelled = false;
    void remoteChatService
      .loadMessageTranslations({
        messageIds,
        currentUserId,
        targetLanguage: recipientTargetLanguage,
      })
      .then((res) => {
        if (cancelled || !res.success || !res.data) return;
        const rows = Object.values(res.data);
        if (rows.length === 0) return;
        setMessageTranslations((prev) =>
          mergeMessageTranslations(prev, rows, currentUserId, recipientTargetLanguage),
        );
      });
    return () => {
      cancelled = true;
    };
  }, [
    isRemoteChatMode,
    profile.authUserId,
    activeConversationMessageIdsKey,
    recipientTargetLanguage,
    remoteChatService,
  ]);

  // Réinitialise les traductions en mémoire si la langue cible ou l'utilisateur change.
  useEffect(() => {
    setMessageTranslations({});
  }, [profile.authUserId, recipientTargetLanguage]);

  // Réinitialise l'état de suspension lors d'un changement de compte.
  useEffect(() => {
    setMessagingSuspension(null);
  }, [profile.authUserId]);

  // Abonnement Realtime SUNGA LINGUA strictement filtré sur `recipient_id`.
  useEffect(() => {
    const currentUserId = profile.authUserId;
    if (!isRemoteChatMode || !currentUserId || !activeConversationId) {
      return;
    }
    let disposed = false;
    const handle = remoteChatService.subscribeToMessageTranslations({
      recipientId: currentUserId,
      onEvent: (event) => {
        if (disposed) return;
        setMessageTranslations((prev) =>
          applyMessageTranslationRealtimeEvent(
            prev,
            event.eventType,
            event.record,
            currentUserId,
            recipientTargetLanguage,
          ),
        );
      },
    });
    return () => {
      disposed = true;
      handle.unsubscribe();
    };
  }, [
    isRemoteChatMode,
    profile.authUserId,
    activeConversationId,
    recipientTargetLanguage,
    remoteChatService,
  ]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  // Persistance et suivi réactif de session Supabase (auth.uid() + profiles.account_type strict)
  useEffect(() => {
    let active = true;

    const syncUser = async (user: User) => {
      if (
        activeRouteRef.current === 'register' ||
        activeRouteRef.current === 'auth_callback' ||
        isAuthRecoveryInProgressRef.current ||
        isProfileFinalizationInFlight()
      ) {
        return;
      }

      if (active) {
        setRoleResolutionPhase('resolving_role');
        setProfileResolutionError(null);
      }
      try {
        const userEmail = (user.email ?? '').trim().toLowerCase();
        const matchingDraft = loadPendingRegistrationDraft(userEmail || undefined);
        const resolution = await resolveAuthenticatedAccountRegistration({
          userId: user.id,
          email: userEmail,
          userMetadata: (user.user_metadata ?? {}) as Record<string, unknown>,
          draft: matchingDraft,
          clearDraftOnSuccess: clearPendingRegistrationDraft,
        });
        const latestRoute = getCurrentRoute();
        if (
          !active ||
          latestRoute === 'register' ||
          latestRoute === 'auth_callback' ||
          isAuthRecoveryInProgressRef.current
        ) {
          return;
        }

        if (resolution.status === 'ready' && resolution.snapshot?.found) {
          const snapshot = resolution.snapshot;
          const resolvedRole = resolveAuthoritativeRoleFromSnapshot(snapshot);
          setProfile((prev) => ({
            ...hydrateProfileFromDbSnapshot(prev, snapshot),
            isVisitor: false,
          }));
          setAuthoritativeDbRole(resolvedRole);
          setProfileResolutionError(null);
          setRoleResolutionPhase('resolved');
          void setLanguage(snapshot.preferredLanguage, { skipRemoteSync: true });
        } else {
          // Fail-closed : aucune bascule silencieuse vers user_metadata ; afficher l'erreur exacte
          setProfile((prev) => ({
            ...prev,
            authUserId: user.id,
            email: user.email ?? prev.email ?? '',
            isVisitor: false,
          }));
          setAuthoritativeDbRole(null);
          setProfileResolutionError(
            resolution.errorMessage ||
              resolution.failure?.message ||
              'Votre compte est authentifié mais votre fiche `profiles` est introuvable ou inaccessible.',
          );
          setRoleResolutionPhase('profile_error');
        }
      } catch (err) {
        const latestRoute = getCurrentRoute();
        if (
          !active ||
          latestRoute === 'register' ||
          latestRoute === 'auth_callback' ||
          isAuthRecoveryInProgressRef.current
        ) {
          return;
        }
        setProfile((prev) => ({
          ...prev,
          authUserId: user.id,
          email: user.email ?? prev.email ?? '',
          isVisitor: false,
        }));
        setAuthoritativeDbRole(null);
        setProfileResolutionError(
          err instanceof Error
            ? err.message
            : 'Erreur lors de la vérification du rôle utilisateur.',
        );
        setRoleResolutionPhase('profile_error');
      }
    };

    if (activeRoute !== 'auth_callback') {
      if (!isSupabaseConfigured()) {
        if (activeRoute === 'main') {
          setRoleResolutionPhase('resolved');
        }
      } else {
        void getActiveSupabaseSession()
          .then(async (session) => {
            if (!active) return;
            if (!session?.user || !session.user.email_confirmed_at) {
              if (activeRouteRef.current === 'main') {
                const isExplicitVisitor =
                  typeof window !== 'undefined' &&
                  new URLSearchParams(window.location.search).get('visitor') === '1';
                if (isExplicitVisitor) {
                  setProfile((prev) => ({ ...prev, isVisitor: true, authUserId: null }));
                  setAuthoritativeDbRole(null);
                  setRoleResolutionPhase('resolved');
                } else {
                  setRoleResolutionPhase('unauthenticated');
                  setActiveRoute('login');
                }
              }
              return;
            }
            await syncUser(session.user);
            if (active && activeRouteRef.current !== 'register') {
              setActiveRoute('main');
            }
          })
          .catch(() => {
            if (!active) return;
            if (activeRouteRef.current === 'main') {
              setRoleResolutionPhase('unauthenticated');
              setActiveRoute('login');
            }
          });
      }
    }

    const unsubscribe = subscribeToSupabaseAuthChanges((event, session) => {
      if (!active) return;
      if (event === 'SIGNED_OUT' || !session?.user) {
        const hadActiveAuthenticatedUser =
          activeRouteRef.current === 'main' && !isExplicitSignOutRef.current;
        isExplicitSignOutRef.current = false;
        setAuthoritativeDbRole(null);
        setProfileResolutionError(null);
        setRoleResolutionPhase('unauthenticated');
        setProfile((prev) => ({
          ...prev,
          authUserId: null,
        }));
        if (hadActiveAuthenticatedUser) {
          showState('session_expired', {
            nonDismissable: true,
            onPrimary: () => {
              clearState('session_expired');
              navigateTo('login');
            },
          });
        }
        return;
      }
      // Ne jamais court-circuiter le callback, l'inscription ou une connexion/finalisation en cours
      if (
        activeRouteRef.current === 'auth_callback' ||
        activeRouteRef.current === 'register' ||
        isAuthRecoveryInProgressRef.current ||
        isProfileFinalizationInFlight()
      ) {
        return;
      }
      if (session.user.email_confirmed_at) {
        void syncUser(session.user);
        if (event === 'TOKEN_REFRESHED') {
          setActiveRoute((curr) =>
            curr === 'auth_callback' || curr === 'register' ? curr : 'main',
          );
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const handleRetryProfileResolution = async () => {
    setIsRetryingProfile(true);
    setRoleResolutionPhase('resolving_role');
    setProfileResolutionError(null);
    isAuthRecoveryInProgressRef.current = true;
    try {
      const session = await getActiveSupabaseSession();
      if (!session?.user) {
        setAuthoritativeDbRole(null);
        setRoleResolutionPhase('unauthenticated');
        navigateTo('login');
        return;
      }
      const userEmail = (session.user.email ?? '').trim().toLowerCase();
      const resolution = await resolveAuthenticatedAccountRegistration({
        userId: session.user.id,
        email: userEmail,
        userMetadata: (session.user.user_metadata ?? {}) as Record<string, unknown>,
        draft: loadPendingRegistrationDraft(userEmail || undefined),
        clearDraftOnSuccess: clearPendingRegistrationDraft,
      });

      if (resolution.status === 'ready' && resolution.snapshot?.found) {
        const snapshot = resolution.snapshot;
        setProfile((prev) => ({
          ...hydrateProfileFromDbSnapshot(prev, snapshot),
          isVisitor: false,
        }));
        setAuthoritativeDbRole(resolveAuthoritativeRoleFromSnapshot(snapshot));
        setProfileResolutionError(null);
        setRoleResolutionPhase('resolved');
        void setLanguage(snapshot.preferredLanguage, { skipRemoteSync: true });
      } else {
        setAuthoritativeDbRole(null);
        setProfileResolutionError(
          resolution.errorMessage ||
            resolution.failure?.message ||
            'Votre fiche `profiles` reste inaccessible depuis Supabase. Veuillez réessayer ou vous reconnecter.',
        );
        setRoleResolutionPhase('profile_error');
      }
    } catch (err) {
      setAuthoritativeDbRole(null);
      setProfileResolutionError(
        err instanceof Error
          ? err.message
          : 'Impossible de joindre Supabase pour vérifier votre profil.',
      );
      setRoleResolutionPhase('profile_error');
    } finally {
      isAuthRecoveryInProgressRef.current = false;
      setIsRetryingProfile(false);
    }
  };

  const unreadChatCount = useMemo(
    () =>
      conversations.reduce(
        (sum, c) => (c.isArchived ? sum : sum + c.unreadCount),
        0,
      ),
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
    isAuthRecoveryInProgressRef.current = true;

    try {
      const outcome = await signInWithEmailPassword({
        email: emailCheck.normalizedEmail,
        password,
      });

      if (!outcome.success || !outcome.user) {
        const errMsg =
          outcome.errorMessage ||
          'Adresse e-mail ou mot de passe incorrect.';
        if (outcome.emailNotConfirmed) {
          setUnconfirmedEmail(emailCheck.normalizedEmail);
          showState('email_unverified', {
            targetEmail: emailCheck.normalizedEmail,
            onPrimary: async () => {
              clearState('email_unverified');
              const resendRes = await resendSignupConfirmationEmail({
                email: emailCheck.normalizedEmail,
                emailRedirectTo: getAuthCallbackRedirectUrl(),
              });
              if (resendRes.success) {
                setResendCooldown(60);
                setLoginErrorMessage(null);
                setNoticeMessage(
                  `Un nouveau lien de confirmation vient d'être envoyé à ${emailCheck.normalizedEmail}. Ouvrez votre boîte e-mail et cliquez sur le lien pour activer votre compte.`,
                );
              } else {
                const msg =
                  resendRes.errorMessage ||
                  "Impossible de renvoyer l'e-mail de confirmation.";
                setLoginErrorMessage(msg);
                const c = classifySystemError(msg, { scope: 'auth' });
                if (c.kind === 'system_state' && c.stateId === 'rate_limited') {
                  showState('rate_limited', {
                    retryAfterSeconds: c.retryAfterSeconds ?? 60,
                    onPrimary: () => clearState('rate_limited'),
                  });
                }
              }
            },
            secondaryLabel: 'Retour',
            onSecondary: () => clearState('email_unverified'),
          });
        } else {
          const classified = classifySystemError(errMsg, { scope: 'auth' });
          if (classified.kind === 'system_state') {
            if (classified.stateId === 'invalid_credentials') {
              showState('invalid_credentials', {
                onPrimary: () => clearState('invalid_credentials'),
              });
            } else if (classified.stateId === 'rate_limited') {
              showState('rate_limited', {
                retryAfterSeconds: classified.retryAfterSeconds ?? 60,
                onPrimary: () => clearState('rate_limited'),
              });
            }
          }
        }
        setLoginErrorMessage(errMsg);
        return;
      }

      const loggedUser = outcome.user;
      const confirmedEmail = (loggedUser.email ?? emailCheck.normalizedEmail)
        .trim()
        .toLowerCase();
      const matchingDraft = loadPendingRegistrationDraft(confirmedEmail);

      setRoleResolutionPhase('resolving_role');
      setProfileResolutionError(null);

      const resolution = await resolveAuthenticatedAccountRegistration({
        userId: loggedUser.id,
        email: confirmedEmail,
        userMetadata: (loggedUser.user_metadata ?? {}) as Record<string, unknown>,
        draft: matchingDraft,
        clearDraftOnSuccess: clearPendingRegistrationDraft,
      });

      if (resolution.status === 'ready' && resolution.snapshot?.found) {
        const snapshot = resolution.snapshot;
        const resolvedRole = resolveAuthoritativeRoleFromSnapshot(snapshot);
        setProfile((prev) => ({
          ...hydrateProfileFromDbSnapshot(prev, snapshot),
          isVisitor: false,
        }));
        setAuthoritativeDbRole(resolvedRole);
        setProfileResolutionError(null);
        setRoleResolutionPhase('resolved');
        setRegistrationWarnings(resolution.warnings);
        setShowProviderSetupAssistant(
          resolution.wasNewlyFinalized && resolvedRole === 'provider',
        );
        void setLanguage(snapshot.preferredLanguage, { skipRemoteSync: true });
      } else {
        // Fail-closed : ne jamais déduire le rôle depuis user_metadata et ne jamais masquer finRes.failure
        setProfile((prev) => ({
          ...prev,
          authUserId: loggedUser.id,
          email: confirmedEmail,
          isVisitor: false,
        }));
        setAuthoritativeDbRole(null);
        setProfileResolutionError(
          resolution.errorMessage ||
            resolution.failure?.message ||
            'Votre compte est connecté, mais votre profil Supabase n’a pas pu être chargé ou finalisé.',
        );
        setRoleResolutionPhase('profile_error');
      }

      setPassword('');
      setNoticeMessage(null);
      setLoginErrorMessage(null);
      setUnconfirmedEmail(null);
      setClientRoute('home');
      setProviderRoute('dashboard');
      setIsMissionsOpen(false);
      setPendingOpenMissionId(null);
      navigateTo('main');
    } finally {
      isAuthRecoveryInProgressRef.current = false;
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
    isExplicitSignOutRef.current = true;
    const prevAuthUserId = profile.authUserId;
    await signOutSupabase();
    if (prevAuthUserId) {
      void clearAccountOfflineData(prevAuthUserId);
      void clearAccountMediaBlobs(prevAuthUserId);
    }
    sungaQueryClient.clear();
    sungaPulseRegistry.clearAll();
    setProfile(EMPTY_USER_PROFILE);
    setAuthoritativeDbRole(null);
    setProfileResolutionError(null);
    setRoleResolutionPhase('unauthenticated');
    setClientRoute('home');
    setProviderRoute('dashboard');
    setIsMissionsOpen(false);
    setPendingOpenMissionId(null);
    setActiveConversationId(null);
    setSelectedProvider(null);
    setMissionRequestProvider(null);
    setShowProviderSetupAssistant(false);
    setRegistrationWarnings([]);
    setPassword('');
    setLoginErrorMessage(null);
    setUnconfirmedEmail(null);
    setNoticeMessage(null);
    setLogoutToast('Vous êtes déconnecté.');
    navigateTo('login');
  };

  const handleHomeSearch = (query: string, categoryId?: ServiceCategoryId) => {
    setSearchFilters((prev) => ({
      ...prev,
      query,
      categoryId: categoryId ?? prev.categoryId,
      userCommune: profile.commune,
    }));
    setClientRoute('search');
  };

  const loadRemoteMessagesPage = async (
    conversationId: string,
    beforeCreatedAt?: string | null,
  ) => {
    if (!isRemoteChatMode || !profile.authUserId) return;
    const conv = conversations.find((c) => c.id === conversationId);
    setChatPaginationByConv((prev) => ({
      ...prev,
      [conversationId]: {
        hasMore: prev[conversationId]?.hasMore ?? false,
        nextCursor: prev[conversationId]?.nextCursor ?? null,
        isLoading: true,
      },
    }));

    const res = await remoteChatService.loadMessagesPage({
      conversationId,
      currentUserId: profile.authUserId,
      otherMemberLastReadAt: conv?.otherMemberLastReadAt ?? null,
      beforeCreatedAt: beforeCreatedAt ?? null,
    });

    if (res.success && res.data) {
      const pageData = res.data;
      setConversations((prev) =>
        prev.map((item) =>
          item.id === conversationId
            ? {
                ...item,
                messages: mergePaginatedMessages(item.messages, pageData.messages),
              }
            : item,
        ),
      );
      setChatPaginationByConv((prev) => ({
        ...prev,
        [conversationId]: {
          hasMore: pageData.hasMore,
          nextCursor: pageData.nextCursor,
          isLoading: false,
        },
      }));
    } else {
      setChatActionError(res.error || 'Impossible de charger les messages.');
      setChatPaginationByConv((prev) => ({
        ...prev,
        [conversationId]: {
          hasMore: prev[conversationId]?.hasMore ?? false,
          nextCursor: prev[conversationId]?.nextCursor ?? null,
          isLoading: false,
        },
      }));
    }
  };

  const handleOpenConversation = (id: string) => {
    setChatActionError(null);
    setActiveConversationId(id);
    if (isRemoteChatMode && profile.authUserId) {
      void loadRemoteMessagesPage(id, null);
      void remoteChatService
        .markConversationAsRead({
          conversationId: id,
          userId: profile.authUserId,
        })
        .then((res) => {
          if (res.success && res.data) {
            const readAt = res.data.lastReadAt;
            setConversations((prev) =>
              prev.map((c) =>
                c.id === id ? { ...c, unreadCount: 0, lastReadAt: readAt } : c,
              ),
            );
          } else if (!res.success && res.error) {
            setChatActionError(res.error);
          }
        });
      return;
    }
    setConversations((prev) => markConversationAsRead(prev, id));
  };

  const handleSendMessage = async (
    conversationId: string,
    text: string,
    attachments?: readonly ChatAttachment[],
    replyTo?: ChatReplyPreview | null,
    rawFiles?: readonly File[],
    clientRequestId?: string,
    sendOptions?: Pick<
      SendMessageInput,
      'signal' | 'onUploadProgress' | 'resumeUploads' | 'onUploadCheckpoint'
    >,
  ): Promise<SungaGuardSendOutcome | void> => {
    if (isRemoteChatMode && profile.authUserId) {
      setChatActionError(null);
      const res = await remoteChatService.sendMessage({
        conversationId,
        senderId: profile.authUserId,
        body: text,
        clientRequestId,
        replyTo: replyTo?.id ?? null,
        replyPreview: replyTo ?? null,
        files: rawFiles,
        signal: sendOptions?.signal,
        onUploadProgress: sendOptions?.onUploadProgress,
        resumeUploads: sendOptions?.resumeUploads,
        onUploadCheckpoint: sendOptions?.onUploadCheckpoint,
      });

      const resolvedRequestId = res.clientRequestId ?? clientRequestId ?? '';

      if (res.success && res.data) {
        const savedMsg = res.data;
        const summary =
          savedMsg.text.trim() ||
          (savedMsg.attachments && savedMsg.attachments.length === 1
            ? `Pièce jointe : ${savedMsg.attachments[0].name}`
            : savedMsg.attachments && savedMsg.attachments.length > 1
              ? `${savedMsg.attachments.length} pièces jointes`
              : '');
        setMessagingSuspension(null);
        setConversations((prev) =>
          prev.map((c) =>
            c.id === conversationId
              ? {
                  ...c,
                  lastMessage: summary,
                  lastTime: savedMsg.timestamp,
                  updatedAt: savedMsg.createdAt,
                  messages: mergePaginatedMessages(c.messages, [savedMsg]),
                }
              : c,
          ),
        );
        return {
          status: 'sent',
          message: savedMsg,
          clientRequestId: resolvedRequestId,
        };
      }

      if (res.errorCode === 'GUARD_BLOCKED' && res.guardBlock) {
        return {
          status: 'blocked_by_guard',
          ruleCodes: res.guardBlock.ruleCodes,
          violations30d: res.guardBlock.violations30d,
          message: res.guardBlock.message,
          clientRequestId: resolvedRequestId,
        };
      }

      if (res.errorCode === 'MESSAGING_SUSPENDED' && res.guardSuspension) {
        setMessagingSuspension(res.guardSuspension);
        return {
          status: 'messaging_suspended',
          suspendedUntil: res.guardSuspension.suspendedUntil,
          ruleCodes: res.guardSuspension.ruleCodes,
          violations30d: res.guardSuspension.violations30d,
          message: res.guardSuspension.message,
          clientRequestId: resolvedRequestId,
        };
      }

      if (res.errorCode === 'CANCELLED') {
        return {
          status: 'technical_error',
          error: res.error || 'Envoi annulé.',
          errorCode: 'CANCELLED',
          clientRequestId: resolvedRequestId,
        };
      }

      // Erreur technique ou fonctionnalité temporairement désactivée :
      // ne jamais compter comme une infraction SUNGA GUARD.
      const errMsg = res.error || 'Erreur technique lors de l’envoi du message.';
      const classified = classifySystemError(errMsg, { scope: 'general' });
      if (
        classified.kind === 'system_state' &&
        (classified.stateId === 'access_denied' ||
          classified.stateId === 'offline' ||
          classified.stateId === 'timeout' ||
          classified.stateId === 'content_unavailable')
      ) {
        showState(classified.stateId, {
          onPrimary: () => clearState(classified.stateId),
        });
      }
      return {
        status: 'technical_error',
        error: errMsg,
        errorCode: res.errorCode,
        clientRequestId: resolvedRequestId,
      };
    }

    setConversations((prev) =>
      appendDemoMessage(prev, conversationId, text, undefined, attachments, replyTo),
    );
  };

  const handleRequestAttachmentSignedUrl = (attachment: ChatAttachment) => {
    if (!isRemoteChatMode || !attachment.objectPath) return;
    setChatActionError(null);
    void remoteChatService
      .getAttachmentSignedUrl({
        objectPath: attachment.objectPath,
        conversationId: attachment.conversationId,
      })
      .then((res) => {
        if (!res.success || !res.data) {
          const errMsg =
            res.error || 'Impossible de générer le lien sécurisé pour cette pièce jointe.';
          setChatActionError(errMsg);
          return;
        }
        const { signedUrl, expiresAt } = res.data;
        setConversations((prev) =>
          prev.map((conv) => ({
            ...conv,
            messages: conv.messages.map((msg) => ({
              ...msg,
              attachments: msg.attachments?.map((att) =>
                att.id === attachment.id
                  ? {
                      ...att,
                      signedUrl,
                      signedUrlExpiresAt: expiresAt,
                      previewUrl:
                        isSafePreviewableImageAttachment(att) ||
                        isSafePreviewableVideoAttachment(att) ||
                        att.kind === 'audio'
                          ? signedUrl
                          : undefined,
                    }
                  : att,
              ),
            })),
          })),
        );
      });
  };

  const directChatInFlightRef = useRef<Set<string>>(new Set());

  const handleStartChatWithProvider = async (provider: DemoProvider): Promise<void> => {
    const goToSpaceChat = () => {
      if (effectiveRole === 'provider') {
        setProviderRoute('chat');
      } else {
        setClientRoute('chat');
      }
    };

    if (isRemoteChatMode && profile.authUserId) {
      const targetId = provider.id.trim().toLowerCase();
      if (targetId === profile.authUserId.trim().toLowerCase()) {
        setChatActionError('Impossible de créer une conversation avec vous-même.');
        return;
      }
      if (directChatInFlightRef.current.has(targetId)) {
        return;
      }
      directChatInFlightRef.current.add(targetId);
      setChatActionError(null);
      try {
        const res = await remoteChatService.openOrCreateDirectConversation({
          currentUserId: profile.authUserId,
          otherUserId: provider.id,
        });
        if (!res.success || !res.data) {
          setChatActionError(
            res.error || 'Impossible d’ouvrir cette conversation sur Supabase.',
          );
          setSelectedProvider(null);
          goToSpaceChat();
          return;
        }
        await reloadConversations();
        setSelectedProvider(null);
        goToSpaceChat();
        handleOpenConversation(res.data.conversationId);
      } finally {
        directChatInFlightRef.current.delete(targetId);
      }
      return;
    }

    const result = openOrCreateProviderConversation(conversations, provider);
    setConversations(result.conversations);
    setActiveConversationId(result.conversationId);
    setSelectedProvider(null);
    goToSpaceChat();
  };

  const handleStartDirectChatFromQr = async (
    resolved: QrResolvedProfile,
  ): Promise<{ success: boolean; error?: string }> => {
    if (!isRemoteChatMode || !profile.authUserId) {
      return {
        success: false,
        error: 'Connectez-vous à votre compte SUNGA pour démarrer une conversation.',
      };
    }
    if (resolved.userId.toLowerCase() === profile.authUserId.toLowerCase()) {
      return {
        success: false,
        error: 'Impossible de créer une conversation avec vous-même.',
      };
    }
    if (resolved.isBlocked || !resolved.canMessage) {
      return {
        success: false,
        error:
          resolved.blockReason ||
          'Les échanges avec ce compte sont bloqués ou non autorisés.',
      };
    }

    setChatActionError(null);
    const res = await remoteChatService.openOrCreateDirectConversation({
      currentUserId: profile.authUserId,
      otherUserId: resolved.userId,
    });

    if (!res.success || !res.data) {
      return {
        success: false,
        error: res.error || 'Impossible d’ouvrir cette conversation sur Supabase.',
      };
    }

    const conversationId = res.data.conversationId;
    const roleLabel =
      resolved.accountType === 'provider'
        ? 'Prestataire SUNGA'
        : 'Client SUNGA';

    const loadedRes = await remoteChatService.loadConversations({
      currentUserId: profile.authUserId,
    });

    if (loadedRes.success && loadedRes.data) {
      lastRemoteSyncRef.current = Date.now();
      const hasMatch = loadedRes.data.some((conv) => conv.id === conversationId);

      const enriched = loadedRes.data.map((conv) => {
        if (conv.id !== conversationId) return conv;
        const lowerName = conv.participantName.trim().toLowerCase();
        const isPlaceholder =
          !lowerName ||
          lowerName === 'utilisateur sunga' ||
          lowerName === 'contact' ||
          lowerName === 'client' ||
          lowerName === 'prestataire';
        return {
          ...conv,
          participantUserId: resolved.userId,
          participantName: isPlaceholder ? resolved.fullName : conv.participantName,
          participantRole: conv.participantRole || roleLabel,
          initials:
            conv.initials === 'US' || conv.initials === 'CT' || isPlaceholder
              ? resolved.initials
              : conv.initials,
        };
      });

      if (!hasMatch) {
        const nowIso = new Date().toISOString();
        setConversations([
          {
            id: conversationId,
            providerId: resolved.userId,
            participantUserId: resolved.userId,
            participantName: resolved.fullName,
            participantRole: roleLabel,
            initials: resolved.initials,
            lastMessage: '',
            lastTime: '',
            unreadCount: 0,
            availabilityKnown: false,
            isOnline: undefined,
            isArchived: false,
            muted: false,
            updatedAt: nowIso,
            isDemo: false,
            isVerified: false,
            dataSource: 'supabase_remote',
            messages: [],
          },
          ...enriched,
        ]);
      } else {
        setConversations(enriched);
      }
    }

    if (effectiveRole === 'provider') {
      setProviderRoute('chat');
    } else {
      setClientRoute('chat');
    }
    handleOpenConversation(conversationId);
    return { success: true };
  };

  const openClientMissions = (_missionId?: string) => {
    // Missions côté client supprimées de l'interface (données et espace prestataire conservés).
  };

  const handleClientUpdateProfile = (next: UserProfileState) => {
    const sanitized: UserProfileState = {
      ...next,
      accountType: 'client',
      isVisitor: effectiveRole === 'visitor',
    };
    setProfile(sanitized);
    if (
      effectiveRole === 'client' &&
      isSupabaseConfigured() &&
      sanitized.authUserId
    ) {
      void updateClientPersonalProfile({
        role: 'client',
        profile: sanitized,
      });
    }
  };

  const handleProviderUpdateProfile = (next: UserProfileState) => {
    setProfile({
      ...next,
      accountType: 'provider',
      isVisitor: false,
    });
  };

  if (activeRoute === 'public_profile') {
    const match =
      typeof window !== 'undefined'
        ? parsePublicProfilePath(window.location.pathname)
        : null;
    const isAuthed = Boolean(profile.authUserId && !profile.isVisitor && authoritativeDbRole);
    return (
      <PublicProfileRouteView
        code={match?.code ?? ''}
        viewerUserId={profile.authUserId ?? null}
        isAuthenticated={isAuthed}
        onBackHome={() => {
          if (typeof window !== 'undefined' && window.location.pathname !== '/') {
            window.history.replaceState({}, '', '/');
          }
          if (authoritativeDbRole === 'provider') {
            setProviderRoute('dashboard');
            navigateTo('main');
          } else if (authoritativeDbRole === 'client' || profile.isVisitor) {
            setClientRoute('home');
            navigateTo('main');
          } else {
            navigateTo('login');
          }
        }}
        onRequireLogin={() => {
          navigateTo('login');
        }}
        onStartChatWithProvider={({ providerId, displayName }) => {
          if (typeof window !== 'undefined' && window.location.pathname !== '/') {
            window.history.replaceState({}, '', '/');
          }
          const parts = displayName.trim().split(/\s+/).filter(Boolean);
          const initials =
            `${parts[0]?.charAt(0) ?? ''}${parts[1]?.charAt(0) ?? ''}`.toUpperCase() || 'PR';
          navigateTo('main');
          void handleStartChatWithProvider({
            id: providerId,
            fullName: displayName || 'Prestataire SUNGA',
            initials,
            accentShade: '#FF7A00',
            profession: 'Prestataire SUNGA',
            categoryId: 'plomberie',
            commune: '',
            quartier: '',
            rating: 0,
            reviewCount: 0,
            basePriceFc: 0,
            priceLabel: '',
            isVerified: false,
            isAvailableNow: true,
            isRecommended: false,
            yearsExperience: 0,
            skills: [],
            bio: '',
            shortDescription: '',
            portfolioPlaceholders: [],
            videoDemoTitle: '',
            avatarMediaUrl: '',
            realisationGallery: [],
            interventionZone: '',
            availabilitySchedule: '',
            demoReviews: [],
            isDemo: false,
            hasRating: false,
            hasBasePrice: false,
            availabilityKnown: false,
            yearsExperienceKnown: false,
            categoryKnown: false,
          });
        }}
      />
    );
  }

  if (activeRoute === 'not_found') {
    return (
      <SungaSystemStateScreen
        stateId="not_found"
        payload={{
          role: effectiveRole,
          onPrimary: () => {
            if (typeof window !== 'undefined' && window.location.pathname !== '/') {
              window.history.replaceState({}, '', '/');
            }
            if (authoritativeDbRole === 'provider') {
              setProviderRoute('dashboard');
              navigateTo('main');
            } else if (authoritativeDbRole === 'client' || profile.isVisitor) {
              setClientRoute('home');
              navigateTo('main');
            } else {
              navigateTo('login');
            }
          },
        }}
      />
    );
  }

  if (activeRoute === 'main') {
    if (roleResolutionPhase === 'resolving_role') {
      return <RoleLoadingScreen />;
    }

    if (roleResolutionPhase === 'profile_error' || !effectiveRole) {
      return (
        <ProfileResolutionErrorScreen
          message={profileResolutionError}
          onRetry={() => void handleRetryProfileResolution()}
          onSignOut={() => void handleSignOut()}
          isRetrying={isRetryingProfile}
        />
      );
    }

    const activeParticipant = {
      id: profile.authUserId ?? '',
      fullName: `${profile.firstName} ${profile.lastName}`.trim(),
      initials: `${profile.firstName[0] ?? ''}${profile.lastName[0] ?? ''}`.toUpperCase(),
      commune: profile.commune || '',
      quartier: profile.quartier || '',
    };

    if (effectiveRole === 'provider') {
      return (
        <NotificationsProvider userId={profile.authUserId ?? null} role="provider">
        <SungaFadeIn>
          <ProviderLayout
            role={effectiveRole}
          profile={profile}
          isRTL={isRTL}
          activeRoute={providerRoute}
          onSelectRoute={(next) => {
            setProviderRoute(next);
            if (typeof window !== 'undefined') {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}
          showSetupAssistant={showProviderSetupAssistant}
          onDismissSetupAssistant={() => setShowProviderSetupAssistant(false)}
          registrationWarnings={registrationWarnings}
          conversations={conversations}
          activeConversationId={activeConversationId}
          isRemoteChatMode={isRemoteChatMode}
          chatPaginationByConv={chatPaginationByConv}
          chatLoaded={chatLoaded}
          chatLoadError={chatLoadError}
          chatActionError={chatActionError}
          messageTranslations={messageTranslations}
          messagingSuspension={messagingSuspension}
          onMessagingSuspensionExpired={() => setMessagingSuspension(null)}
          onDismissChatActionError={() => setChatActionError(null)}
          onRetryLoadChat={() => void reloadConversations()}
          onLoadOlderMessages={(convId, cursor) =>
            void loadRemoteMessagesPage(convId, cursor)
          }
          onOpenConversation={handleOpenConversation}
          onCloseConversation={() => {
            setChatActionError(null);
            setActiveConversationId(null);
          }}
          onSendMessage={handleSendMessage}
          onMarkChatAsRead={(id) => {
            if (isRemoteChatMode && profile.authUserId) {
              void remoteChatService
                .markConversationAsRead({
                  conversationId: id,
                  userId: profile.authUserId,
                })
                .then((res) => {
                  if (res.success && res.data) {
                    const readAt = res.data.lastReadAt;
                    setConversations((prev) =>
                      prev.map((c) =>
                        c.id === id
                          ? { ...c, unreadCount: 0, lastReadAt: readAt }
                          : c,
                      ),
                    );
                  } else if (!res.success && res.error) {
                    setChatActionError(res.error);
                  }
                });
              return;
            }
            setConversations((prev) => markConversationAsRead(prev, id));
          }}
          onToggleArchive={(id, archived) => {
            if (isRemoteChatMode && profile.authUserId) {
              persistLocalArchivedConversationPreference(profile.authUserId, id, archived);
            }
            setConversations((prev) => archiveConversation(prev, id, archived));
            if (archived && activeConversationId === id) {
              setActiveConversationId(null);
            }
          }}
          onDeleteConversation={
            isRemoteChatMode
              ? undefined
              : (id) => {
                  setConversations((prev) => deleteConversation(prev, id));
                  if (activeConversationId === id) {
                    setActiveConversationId(null);
                  }
                }
          }
          onToggleMute={(id) => {
            if (isRemoteChatMode && profile.authUserId) {
              const target = conversations.find((c) => c.id === id);
              const nextMuted = !target?.muted;
              void remoteChatService
                .setConversationMuted({
                  conversationId: id,
                  userId: profile.authUserId,
                  isMuted: nextMuted,
                })
                .then((res) => {
                  if (res.success && res.data) {
                    setConversations((prev) =>
                      prev.map((c) =>
                        c.id === id ? { ...c, muted: res.data!.isMuted } : c,
                      ),
                    );
                  } else if (!res.success && res.error) {
                    setChatActionError(res.error);
                  }
                });
              return;
            }
            setConversations((prev) => toggleConversationMute(prev, id));
          }}
          onStartChatWithProvider={handleStartChatWithProvider}
          onRequestSignedUrl={
            isRemoteChatMode ? handleRequestAttachmentSignedUrl : undefined
          }
          pulseByConversationId={pulseByConversationId}
          onPeerPulseChange={handlePeerPulseChange}
          unreadChatCount={unreadChatCount}
          missions={missions}
          pendingMissionsCount={actionableCountForActiveRole}
          pendingOpenMissionId={pendingOpenMissionId}
          onOpenMissionDetail={(missionId) => setPendingOpenMissionId(missionId)}
          onClearInitialMission={() => setPendingOpenMissionId(null)}
          providerParticipant={activeParticipant}
          onUpdateProfile={handleProviderUpdateProfile}
          onSignOut={handleSignOut}
          onStartDirectChatFromQr={handleStartDirectChatFromQr}
            toastMessage={toastMessage}
            onClearToast={clearToast}
          />
        </SungaFadeIn>
        </NotificationsProvider>
      );
    }

    return (
      <NotificationsProvider
        userId={effectiveRole === 'visitor' ? null : (profile.authUserId ?? null)}
        role={effectiveRole === 'visitor' ? null : 'client'}
      >
      <SungaFadeIn>
        <ClientLayout
          role={effectiveRole}
        profile={profile}
        isRTL={isRTL}
        activeRoute={clientRoute}
        onSelectRoute={(next) => {
          setClientRoute(next);
          if (typeof window !== 'undefined') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }}
        searchFilters={searchFilters}
        onChangeSearchFilters={setSearchFilters}
        onHomeSearch={handleHomeSearch}
        conversations={conversations}
        activeConversationId={activeConversationId}
        isRemoteChatMode={isRemoteChatMode}
        chatPaginationByConv={chatPaginationByConv}
        chatLoaded={chatLoaded}
        chatLoadError={chatLoadError}
        chatActionError={chatActionError}
        messageTranslations={messageTranslations}
        messagingSuspension={messagingSuspension}
        onMessagingSuspensionExpired={() => setMessagingSuspension(null)}
        onDismissChatActionError={() => setChatActionError(null)}
        onRetryLoadChat={() => void reloadConversations()}
        onLoadOlderMessages={(convId, cursor) =>
          void loadRemoteMessagesPage(convId, cursor)
        }
        onOpenConversation={handleOpenConversation}
        onCloseConversation={() => {
          setChatActionError(null);
          setActiveConversationId(null);
        }}
        onSendMessage={handleSendMessage}
        onMarkChatAsRead={(id) => {
          if (isRemoteChatMode && profile.authUserId) {
            void remoteChatService
              .markConversationAsRead({
                conversationId: id,
                userId: profile.authUserId,
              })
              .then((res) => {
                if (res.success && res.data) {
                  const readAt = res.data.lastReadAt;
                  setConversations((prev) =>
                    prev.map((c) =>
                      c.id === id
                        ? { ...c, unreadCount: 0, lastReadAt: readAt }
                        : c,
                    ),
                  );
                } else if (!res.success && res.error) {
                  setChatActionError(res.error);
                }
              });
            return;
          }
          setConversations((prev) => markConversationAsRead(prev, id));
        }}
        onToggleArchive={(id, archived) => {
          if (isRemoteChatMode && profile.authUserId) {
            persistLocalArchivedConversationPreference(profile.authUserId, id, archived);
          }
          setConversations((prev) => archiveConversation(prev, id, archived));
          if (archived && activeConversationId === id) {
            setActiveConversationId(null);
          }
        }}
        onDeleteConversation={
          isRemoteChatMode
            ? undefined
            : (id) => {
                setConversations((prev) => deleteConversation(prev, id));
                if (activeConversationId === id) {
                  setActiveConversationId(null);
                }
              }
        }
        onToggleMute={(id) => {
          if (isRemoteChatMode && profile.authUserId) {
            const target = conversations.find((c) => c.id === id);
            const nextMuted = !target?.muted;
            void remoteChatService
              .setConversationMuted({
                conversationId: id,
                userId: profile.authUserId,
                isMuted: nextMuted,
              })
              .then((res) => {
                if (res.success && res.data) {
                  setConversations((prev) =>
                    prev.map((c) =>
                      c.id === id ? { ...c, muted: res.data!.isMuted } : c,
                    ),
                  );
                } else if (!res.success && res.error) {
                  setChatActionError(res.error);
                }
              });
            return;
          }
          setConversations((prev) => toggleConversationMute(prev, id));
        }}
        onStartChatWithProvider={handleStartChatWithProvider}
        onRequestSignedUrl={
          isRemoteChatMode ? handleRequestAttachmentSignedUrl : undefined
        }
        pulseByConversationId={pulseByConversationId}
        onPeerPulseChange={handlePeerPulseChange}
        unreadChatCount={unreadChatCount}
        onUpdateProfile={handleClientUpdateProfile}
        onSignOut={handleSignOut}
        onNavigateToLogin={() => {
          setProfile((prev) => ({ ...prev, isVisitor: false }));
          setRoleResolutionPhase('unauthenticated');
          navigateTo('login');
        }}
        onNavigateToRegister={() => {
          setProfile((prev) => ({ ...prev, isVisitor: false }));
          setRoleResolutionPhase('unauthenticated');
          navigateTo('register');
        }}
        favoriteProviderIds={favoriteProviderIds}
        onToggleFavoriteProvider={(providerId) =>
          setFavoriteProviderIds((prev) =>
            toggleFavoriteProviderId(prev, providerId),
          )
        }
        clientReviews={clientReviews}
        onAddClientReview={(input) => {
          const res = addLocalClientReview(clientReviews, input);
          if (!res.error) {
            setClientReviews(res.reviews);
          }
          return { error: res.error };
        }}
        onStartDirectChatFromQr={handleStartDirectChatFromQr}
        isMissionsOpen={isMissionsOpen}
        pendingOpenMissionId={pendingOpenMissionId}
        onOpenMissions={(missionId) => openClientMissions(missionId)}
        onCloseMissions={() => {
          setIsMissionsOpen(false);
          setPendingOpenMissionId(null);
        }}
        onClearInitialMission={() => setPendingOpenMissionId(null)}
        clientParticipant={activeParticipant}
        pendingMissionsCount={actionableCountForActiveRole}
        selectedProvider={selectedProvider}
        onSelectProvider={setSelectedProvider}
        missionRequestProvider={missionRequestProvider}
        onOpenMissionRequest={setMissionRequestProvider}
        onCreateMissionSubmit={(payload) => {
          const res = guardedCreateClientMission(effectiveRole, createMission, payload);
          if (res.success && res.mission) {
            openClientMissions(res.mission.id);
          }
          return res;
        }}
          toastMessage={toastMessage}
          onClearToast={clearToast}
        />
      </SungaFadeIn>
      </NotificationsProvider>
    );
  }

  return (
    <div
      className="relative flex min-h-dvh w-full flex-col overflow-x-hidden bg-[#FFFFFF] dark:bg-[#151515] font-['Manrope',sans-serif] text-[#151515] dark:text-[#FFFFFF] transition-colors"
      dir={isRTL ? 'rtl' : 'ltr'}
    >
      {/* Notification brève de déconnexion */}
      {logoutToast ? (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 top-5 z-50 flex justify-center px-4"
        >
          <div className="flex items-center gap-2 rounded-full bg-[#151515] dark:bg-[#2A2A2D] px-4 py-2.5 text-[14px] font-medium text-[#FFFFFF]">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#FF7A00]" aria-hidden="true" />
            <span>{logoutToast}</span>
          </div>
        </div>
      ) : null}

      {activeRoute === 'auth_callback' ? (
        <div className="flex min-h-dvh w-full flex-col items-center justify-center px-4 py-8">
          <WebAuthCallbackScreen
            onConfirmedIntoExistingProfile={(snapshot) => {
              const resolvedRole = resolveAuthoritativeRoleFromSnapshot(snapshot);
              setProfile((prev) => ({
                ...hydrateProfileFromDbSnapshot(prev, snapshot),
                isVisitor: false,
              }));
              setAuthoritativeDbRole(resolvedRole);
              setProfileResolutionError(null);
              setRoleResolutionPhase('resolved');
              void setLanguage(snapshot.preferredLanguage, { skipRemoteSync: true });
              setShowProviderSetupAssistant(false);
              setClientRoute('home');
              setProviderRoute('dashboard');
              navigateTo('main');
            }}
            onConfirmedNewProfile={(seed) => {
              setProfile((prev) => ({
                ...buildProfileFromRegisterSeed(prev, seed),
                isVisitor: false,
              }));
              setAuthoritativeDbRole(seed.accountType);
              setProfileResolutionError(null);
              setRoleResolutionPhase('resolved');
              if (isSupabaseConfigured() && seed.authUserId) {
                void fetchSignedInProfileSnapshot(seed.authUserId, seed.email)
                  .then((snap) => {
                    if (snap?.found) {
                      setAuthoritativeDbRole(
                        resolveAuthoritativeRoleFromSnapshot(snap),
                      );
                      setProfile((prev) => ({
                        ...hydrateProfileFromDbSnapshot(prev, snap),
                        isVisitor: false,
                      }));
                    }
                  })
                  .catch(() => {});
              }
              void setLanguage(seed.preferredLanguage, { skipRemoteSync: true });
              setRegistrationWarnings(seed.warnings ?? []);
              setShowProviderSetupAssistant(seed.accountType === 'provider');
              setClientRoute('home');
              setProviderRoute('dashboard');
              navigateTo('main');
            }}
            onNavigateToLogin={(prefillEmail) => {
              if (prefillEmail) setEmail(prefillEmail);
              navigateTo('login');
            }}
          />
        </div>
      ) : activeRoute === 'register' ? (
        <WebRegisterScreen
          onNavigateToLogin={(prefillEmail) => {
            if (prefillEmail) setEmail(prefillEmail);
            navigateTo('login');
          }}
          onRegisterSuccess={(seed) => {
            setProfile((prev) => ({
              ...buildProfileFromRegisterSeed(prev, seed),
              isVisitor: false,
            }));
            setAuthoritativeDbRole(seed.accountType);
            setProfileResolutionError(null);
            setRoleResolutionPhase('resolved');
            if (isSupabaseConfigured() && seed.authUserId) {
              void fetchSignedInProfileSnapshot(seed.authUserId, seed.email)
                .then((snap) => {
                  if (snap?.found) {
                    setAuthoritativeDbRole(
                      resolveAuthoritativeRoleFromSnapshot(snap),
                    );
                    setProfile((prev) => ({
                      ...hydrateProfileFromDbSnapshot(prev, snap),
                      isVisitor: false,
                    }));
                  }
                })
                .catch(() => {});
            }
            void setLanguage(seed.preferredLanguage, { skipRemoteSync: true });
            setRegistrationWarnings(seed.warnings ?? []);
            setShowProviderSetupAssistant(seed.accountType === 'provider');
            setClientRoute('home');
            setProviderRoute('dashboard');
            navigateTo('main');
          }}
        />
      ) : (
        <main className="mx-auto flex min-h-dvh w-full max-w-[460px] flex-col px-4 pt-10 pb-8">
          <WebBrandHeader compact />

          <form
            onSubmit={handleLoginSubmit}
            noValidate
            className="flex flex-1 flex-col"
          >
            <div className="mb-8">
              <h1 className="text-[24px] font-bold leading-tight text-[#151515] dark:text-[#FFFFFF]">
                {t.auth.loginTitle}
              </h1>
              <p className="mt-1.5 text-[15px] leading-6 text-[#6E6E6E] dark:text-[#9CA3AF]">
                {t.auth.loginSubtitle}
              </p>
            </div>

            <WebAuthInput
              label={t.settingsExtra.accountEmailLabel}
              isEmail
              value={email}
              onChange={(val) => {
                setEmail(val);
                if (emailError) setEmailError(undefined);
                if (loginErrorMessage) setLoginErrorMessage(null);
                if (noticeMessage) setNoticeMessage(null);
                if (unconfirmedEmail) setUnconfirmedEmail(null);
              }}
              placeholder="name@domain.com"
              autoComplete="email"
              error={emailError}
            />

            <WebAuthInput
              label={t.auth.passwordLabel}
              isPassword
              value={password}
              onChange={(val) => {
                setPassword(val);
                if (passwordError) setPasswordError(undefined);
                if (loginErrorMessage) setLoginErrorMessage(null);
              }}
              placeholder="••••••••"
              autoComplete="current-password"
              error={passwordError}
            />

            {loginErrorMessage ? (
              <div
                role="alert"
                className="mb-4 rounded-xl bg-[#FEF2F2] dark:bg-[#450A0A]/40 px-3.5 py-3 text-[14px] leading-5 text-[#C62828] dark:text-[#FCA5A5]"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  <span>{loginErrorMessage}</span>
                </div>

                {unconfirmedEmail ? (
                  <button
                    type="button"
                    disabled={isResending || resendCooldown > 0}
                    onClick={() => void handleResendUnconfirmedEmail()}
                    className="mt-3 inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#FF7A00] px-3.5 py-2 text-[13px] font-bold text-[#FFFFFF] hover:bg-[#E86E00] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isResending ? (
                      <SungaLoader variant="button" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {resendCooldown > 0
                        ? getUiChromeCopy(language).resendEmailCooldown.replace(
                            '{seconds}',
                            String(resendCooldown),
                          )
                        : getUiChromeCopy(language).resendEmailCta}
                    </span>
                  </button>
                ) : null}
              </div>
            ) : null}

            {noticeMessage ? (
              <div
                role="status"
                aria-live="polite"
                className="mb-4 flex items-start gap-2.5 rounded-xl bg-[#FFF8F2] dark:bg-[#241B14] px-3.5 py-3 text-[14px] leading-5 text-[#151515] dark:text-[#FFFFFF]"
              >
                {unconfirmedEmail ? (
                  <CheckCircle2
                    className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#FF7A00]"
                    aria-hidden="true"
                  />
                ) : (
                  <Info
                    className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#FF7A00]"
                    aria-hidden="true"
                  />
                )}
                <span>{noticeMessage}</span>
              </div>
            ) : null}

            <div className="mt-auto pt-8">
              <WebPrimaryButton
                label={t.auth.loginButton}
                disabled={!isValidEmail(email) || password.length === 0}
                loading={isLoading}
              />

              <div className="mt-4 flex flex-col items-center gap-1">
                <button
                  type="button"
                  onClick={() => navigateTo('register')}
                  className="inline-flex min-h-[44px] cursor-pointer items-center px-3 text-[15px] font-bold text-[#FF7A00] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF7A00]"
                >
                  {t.auth.registerLink}
                </button>
              </div>
            </div>
          </form>
        </main>
      )}
      <SungaOfflineStatusBar currentUserId={profile.authUserId} />
    </div>
  );
}

let hasPlayedSungaSplash = false;

export default function App() {
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    if (hasPlayedSungaSplash) return false;
    const init = getInitialRoute();
    if (init === 'auth_callback' || init === 'public_profile') {
      hasPlayedSungaSplash = true;
      return false;
    }
    return true;
  });

  useEffect(() => {
    if (!showSplash && typeof document !== 'undefined') {
      document.documentElement.classList.remove('sunga-boot');
    }
  }, [showSplash]);

  const supabaseMissionAdapter = useMemo(
    () =>
      createSupabaseMissionAdapter(() => {
        const client = isSupabaseConfigured() ? getSupabaseClient() : null;
        if (!client) return null;
        return {
          selectMissions: async () => {
            const { data: sessionData } = await client.auth.getSession();
            if (!sessionData?.session?.user) {
              return { data: [], error: null };
            }
            const { data, error } = await client
              .from('missions')
              .select('id, client_id, provider_id, status, title, description, created_at, updated_at')
              .order('created_at', { ascending: false });
            const rows = Array.isArray(data)
              ? data.map((row) => ({
                  ...(row as Omit<SupabaseMissionRow, 'completed_at'>),
                  completed_at: null,
                }))
              : null;
            return {
              data: rows,
              error: error ? { message: error.message } : null,
            };
          },
          selectParticipants: async (missionIds) => {
            if (missionIds.length === 0) {
              return { data: [], error: null };
            }
            const { data, error } = await client
              .from('mission_participant_profiles')
              .select('mission_id, mission_status, user_id, first_name, last_name, commune, neighborhood, avatar_path, account_type, role_in_mission')
              .in('mission_id', [...missionIds]);
            return {
              data: (data as SupabaseMissionParticipantProfileRow[] | null) ?? null,
              error: error ? { message: error.message } : null,
            };
          },
        };
      }),
    [],
  );

  return (
    <SungaErrorBoundary>
      <QueryClientProvider client={sungaQueryClient}>
        <SungaI18nProvider>
          <SungaThemeProvider>
            <SystemStateProvider>
              <MissionProvider adapter={supabaseMissionAdapter}>
                <AppContent />
                {showSplash ? (
                  <SungaSplashScreen
                    onComplete={() => {
                      hasPlayedSungaSplash = true;
                      setShowSplash(false);
                    }}
                  />
                ) : null}
              </MissionProvider>
            </SystemStateProvider>
          </SungaThemeProvider>
        </SungaI18nProvider>
      </QueryClientProvider>
    </SungaErrorBoundary>
  );
}
