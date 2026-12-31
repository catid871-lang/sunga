import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FolderOpen, Radio, Video, X } from 'lucide-react';
import {
  DemoConversation,
  DemoProvider,
  UserProfileState,
} from '../../data/sungaMockData';
import {
  ChatAttachment,
  ChatReplyPreview,
  MessageTranslationMap,
  SendMessageInput,
  SungaGuardSendOutcome,
  SungaGuardSuspensionInfo,
  SungaPulseActivity,
  SungaPulsePeerState,
} from '../../chat';
import { QrResolvedProfile } from '../../qr';
import { MissionParticipant, MissionRecord } from '../../missions/missionTypes';
import { S1AbsenceSettingsRecord } from '../../utils/sungaOneRules';
import { SupabaseCategoryOption } from '../../services/registrationService';
import { S1ScreenId, WebS1CenterScreen } from '../../components/main/S1CenterComponents';
import { WebChatScreen } from '../../components/main/WebChatScreen';
import { WebProfileScreen } from '../../components/main/WebProfileScreen';
import { WebProviderDetailModal } from '../../components/main/WebProviderDetailModal';
import { WebProviderSetupAssistant } from '../../components/main/WebProviderSetupAssistant';
import { WebSettingsScreen } from '../../components/main/WebSettingsScreen';
import { WebMissionsScreen } from '../../components/missions/WebMissionsScreen';
import { WebBackgroundEffects } from '../../components/WebBackgroundEffects';
import { SungaScreenTransition } from '../../components/missions/SungaMotion';
import {
  AuthoritativeSpaceRole,
  guardSpaceAccess,
} from '../shared/roleAccess';
import {
  getConfiguredSupportChannel,
  isAccountStatusSuspended,
  SungaSystemStateScreen,
} from '../../systemStates';
import { ProviderDashboard } from './ProviderDashboard';
import { ProviderNavigation } from './ProviderNavigation';
import {
  NotificationNavigationTarget,
  NotificationsCenterSheet,
  useNotifications,
} from '../../notifications';
import {
  ProviderRouteId,
  ProviderWorkspaceTab,
  resolveProviderRoute,
} from './ProviderRoutes';
import {
  computeProviderEarningsSummary,
  fetchProviderWorkspaceData,
  ProviderAreaItem,
  ProviderServiceItem,
} from './ProviderServices';
import { ProviderWorkspaceViews } from './ProviderWorkspaceViews';
import { ProviderRealisationsScreen } from '../../video';
import { ProviderLiveScreen } from '../../live';
import {
  CayoAiChatIntegration,
  CayoAiControlCenter,
  CayoAiProviderConversationSummary,
  CayoAiTabId,
  useCayoAi,
} from '../../cayoAi';

export interface ProviderLayoutProps {
  role: AuthoritativeSpaceRole;
  profile: UserProfileState;
  isRTL: boolean;
  activeRoute: ProviderRouteId;
  onSelectRoute: (route: ProviderRouteId) => void;
  showSetupAssistant: boolean;
  onDismissSetupAssistant: () => void;
  registrationWarnings: readonly string[];
  // Chat
  conversations: readonly DemoConversation[];
  activeConversationId: string | null;
  isRemoteChatMode: boolean;
  chatPaginationByConv: Record<
    string,
    { hasMore: boolean; nextCursor: string | null; isLoading: boolean }
  >;
  chatLoaded: boolean;
  chatLoadError: string | null;
  chatActionError: string | null;
  messageTranslations?: MessageTranslationMap;
  messagingSuspension?: SungaGuardSuspensionInfo | null;
  onMessagingSuspensionExpired?: () => void;
  onDismissChatActionError: () => void;
  onRetryLoadChat: () => void;
  onLoadOlderMessages: (conversationId: string, cursor: string) => void;
  onOpenConversation: (id: string) => void;
  onCloseConversation: () => void;
  onSendMessage: (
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
  ) => Promise<SungaGuardSendOutcome | void> | SungaGuardSendOutcome | void;
  onMarkChatAsRead: (id: string) => void;
  onToggleArchive: (id: string, archived: boolean) => void;
  onDeleteConversation?: (id: string) => void;
  onToggleMute: (id: string) => void;
  onStartChatWithProvider: (provider: DemoProvider) => void;
  onRequestSignedUrl?: (attachment: ChatAttachment) => void;
  pulseByConversationId?: Readonly<Record<string, SungaPulseActivity>>;
  onPeerPulseChange?: (conversationId: string, state: SungaPulsePeerState | null) => void;
  unreadChatCount: number;
  // Missions
  missions: readonly MissionRecord[];
  pendingMissionsCount: number;
  pendingOpenMissionId: string | null;
  onOpenMissionDetail: (missionId: string) => void;
  onClearInitialMission: () => void;
  providerParticipant: MissionParticipant;
  // Profile & QR
  onUpdateProfile: (next: UserProfileState) => void;
  onSignOut: () => Promise<void> | void;
  onStartDirectChatFromQr: (
    resolved: QrResolvedProfile,
  ) => Promise<{ success: boolean; error?: string }>;
  toastMessage: string | null;
  onClearToast: () => void;
}

export const ProviderLayout: React.FC<ProviderLayoutProps> = ({
  role,
  profile,
  isRTL,
  activeRoute,
  onSelectRoute,
  showSetupAssistant,
  onDismissSetupAssistant,
  registrationWarnings,
  conversations,
  activeConversationId,
  isRemoteChatMode,
  chatPaginationByConv,
  chatLoaded,
  chatLoadError,
  chatActionError,
  messageTranslations,
  messagingSuspension,
  onMessagingSuspensionExpired,
  onDismissChatActionError,
  onRetryLoadChat,
  onLoadOlderMessages,
  onOpenConversation,
  onCloseConversation,
  onSendMessage,
  onMarkChatAsRead,
  onToggleArchive,
  onDeleteConversation,
  onToggleMute,
  onStartChatWithProvider,
  onRequestSignedUrl,
  pulseByConversationId,
  onPeerPulseChange,
  unreadChatCount,
  missions,
  pendingMissionsCount,
  pendingOpenMissionId,
  onOpenMissionDetail,
  onClearInitialMission,
  providerParticipant,
  onUpdateProfile,
  onSignOut,
  onStartDirectChatFromQr,
  toastMessage,
  onClearToast,
}) => {
  const [workspaceTab, setWorkspaceTab] = useState<ProviderWorkspaceTab>('services');
  const [services, setServices] = useState<ProviderServiceItem[]>([]);
  const [areas, setAreas] = useState<ProviderAreaItem[]>([]);
  const [categories, setCategories] = useState<readonly SupabaseCategoryOption[]>([]);
  const [absenceSettings, setAbsenceSettings] = useState<S1AbsenceSettingsRecord>({
    enabled: false,
    message: '',
    scheduleStart: null,
    scheduleEnd: null,
    availableFrom: null,
    availableUntil: null,
    updatedAt: null,
  });
  const [isWorkspaceLoading, setIsWorkspaceLoading] = useState(true);
  const [isCreateMenuOpen, setIsCreateMenuOpen] = useState(false);
  const [isCreateMenuClosing, setIsCreateMenuClosing] = useState(false);
  const createMenuCloseTimerRef = useRef<number | null>(null);
  const [realisationsAction, setRealisationsAction] = useState<'list' | 'publish'>('list');
  const [liveInitialTab, setLiveInitialTab] = useState<'public' | 'mine' | 'prepare'>('mine');
  const [cayoAiInitialTab, setCayoAiInitialTab] = useState<CayoAiTabId>('overview');
  const notifications = useNotifications();
  const cayoAi = useCayoAi({
    role,
    authUserId: profile.authUserId,
    isVisitor: profile.isVisitor,
  });

  const canCreateContent =
    role === 'provider' && Boolean(profile.authUserId) && !profile.isVisitor;

  const clearCreateMenuTimer = useCallback(() => {
    if (createMenuCloseTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(createMenuCloseTimerRef.current);
      createMenuCloseTimerRef.current = null;
    }
  }, []);

  const openCreateMenu = useCallback(() => {
    clearCreateMenuTimer();
    setIsCreateMenuClosing(false);
    setIsCreateMenuOpen(true);
  }, [clearCreateMenuTimer]);

  const closeCreateMenuImmediately = useCallback(() => {
    clearCreateMenuTimer();
    setIsCreateMenuClosing(false);
    setIsCreateMenuOpen(false);
  }, [clearCreateMenuTimer]);

  const closeCreateMenuSmoothly = useCallback(() => {
    if (!isCreateMenuOpen || isCreateMenuClosing) return;
    if (typeof window === 'undefined') {
      closeCreateMenuImmediately();
      return;
    }
    setIsCreateMenuClosing(true);
    clearCreateMenuTimer();
    createMenuCloseTimerRef.current = window.setTimeout(() => {
      createMenuCloseTimerRef.current = null;
      setIsCreateMenuOpen(false);
      setIsCreateMenuClosing(false);
    }, 160);
  }, [clearCreateMenuTimer, closeCreateMenuImmediately, isCreateMenuClosing, isCreateMenuOpen]);

  useEffect(() => () => clearCreateMenuTimer(), [clearCreateMenuTimer]);

  const handleNotificationNavigate = (target: NotificationNavigationTarget) => {
    setIsRealisationsOpen(false);
    if (target.kind === 'provider_live') {
      setLiveInitialTab('public');
      setIsLiveOpen(true);
      return;
    }
    if (target.kind === 'provider_sunga_one') {
      setS1ModalScreen(target.screen);
      return;
    }
    if (target.kind !== 'provider_route') return;
    if (target.route !== 'chat') {
      onCloseConversation();
    }
    if (target.route === 'services') {
      setWorkspaceTab('earnings');
    }
    if (target.route === 'missions' && target.missionId) {
      onOpenMissionDetail(target.missionId);
    }
    onSelectRoute(target.route);
    if (target.route === 'chat' && target.conversationId) {
      onOpenConversation(target.conversationId);
    }
  };
  const [workspaceWarnings, setWorkspaceWarnings] = useState<string[]>([]);
  const [s1ModalScreen, setS1ModalScreen] = useState<S1ScreenId | null>(null);
  const [isRealisationsOpen, setIsRealisationsOpen] = useState(false);
  const [isLiveOpen, setIsLiveOpen] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<DemoProvider | null>(null);

  useEffect(() => {
    if (!isCreateMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeCreateMenuSmoothly();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeCreateMenuSmoothly, isCreateMenuOpen]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleRealisationsClose = () => {
      setIsRealisationsOpen(false);
      onSelectRoute('dashboard');
    };
    window.addEventListener('realisations:close', handleRealisationsClose);
    return () => {
      window.removeEventListener('realisations:close', handleRealisationsClose);
    };
  }, [onSelectRoute]);

  useEffect(() => {
    let active = true;
    setIsWorkspaceLoading(true);
    void fetchProviderWorkspaceData({ role, profile })
      .then((data) => {
        if (!active) return;
        setServices(data.services);
        setAreas(data.areas);
        setCategories(data.categories);
        setAbsenceSettings(data.absenceSettings);
        setWorkspaceWarnings(data.warnings);
      })
      .finally(() => {
        if (active) setIsWorkspaceLoading(false);
      });
    return () => {
      active = false;
    };
  }, [role, profile.authUserId]);

  const earnings = useMemo(() => computeProviderEarningsSummary(missions), [missions]);

  const cayoAiConversations = useMemo<readonly CayoAiProviderConversationSummary[]>(
    () =>
      conversations.map((conv) => ({
        id: conv.id,
        participantName: conv.participantName,
        lastMessage: conv.lastMessage,
        lastTime: conv.lastTime,
        unreadCount: conv.unreadCount,
        avatarUrl: conv.avatarUrl,
        initials: conv.initials,
      })),
    [conversations],
  );

  const openCayoAiCenter = useCallback(
    (tab: CayoAiTabId = 'overview') => {
      setCayoAiInitialTab(tab);
      onCloseConversation();
      onSelectRoute('cayo_ai');
    },
    [onCloseConversation, onSelectRoute],
  );

  const cayoAiChatIntegration = useMemo<CayoAiChatIntegration>(
    () => ({
      isGlobalActive: cayoAi.profile.isActive,
      agent_name: cayoAi.profile.agent_name,
      isLoading: cayoAi.isLoading,
      groups: cayoAi.groups,
      handoffsCount: cayoAi.handoffConversations.length,
      runsByMessageId: cayoAi.runsByMessageId,
      feedbackByMessageId: cayoAi.feedbackByMessageId,
      getConversationState: cayoAi.getConversationState,
      onOpenControlCenter: openCayoAiCenter,
      onSetConversationMode: cayoAi.setConversationMode,
      onSetConversationExcluded: cayoAi.setConversationExcluded,
      onTakeOverConversation: cayoAi.setConversationTakeover,
      onClearHandoff: cayoAi.clearConversationHandoff,
      onToggleConversationInGroup: cayoAi.toggleConversationInGroup,
      onSubmitFeedback: cayoAi.submitFeedback,
    }),
    [
      cayoAi.clearConversationHandoff,
      cayoAi.feedbackByMessageId,
      cayoAi.getConversationState,
      cayoAi.groups,
      cayoAi.handoffConversations.length,
      cayoAi.isLoading,
      cayoAi.profile.agent_name,
      cayoAi.profile.isActive,
      cayoAi.runsByMessageId,
      cayoAi.setConversationExcluded,
      cayoAi.setConversationMode,
      cayoAi.setConversationTakeover,
      cayoAi.submitFeedback,
      cayoAi.toggleConversationInGroup,
      openCayoAiCenter,
    ],
  );

  const spaceCheck = guardSpaceAccess('provider_space', role);
  if (!spaceCheck.allowed) {
    return (
      <SungaSystemStateScreen
        stateId="access_denied"
        payload={{
          role,
          onPrimary: onSignOut,
        }}
      />
    );
  }

  if (isAccountStatusSuspended(profile.providerDetails.accountStatus)) {
    const supportChannel = getConfiguredSupportChannel();
    return (
      <SungaSystemStateScreen
        stateId="account_suspended"
        payload={{
          role,
          nonDismissable: true,
          supportChannel,
          detail: supportChannel
            ? undefined
            : "Canal de support externe non configuré dans cet environnement.",
          onPrimary: supportChannel
            ? () => {
                if (typeof window !== 'undefined') {
                  window.location.assign(supportChannel);
                }
              }
            : onSignOut,
          secondaryLabel: 'Se déconnecter',
          onSecondary: onSignOut,
        }}
      />
    );
  }

  const resolved = resolveProviderRoute(activeRoute, role);
  const safeRoute = resolved.route;
  const isInActiveConversation = safeRoute === 'chat' && Boolean(activeConversationId);
  const isChatList = safeRoute === 'chat' && !activeConversationId;
  const isEdgeToEdgeProfile = safeRoute === 'profile' || safeRoute === 'settings';

  return (
    <div
      className={`relative min-h-dvh w-full overflow-x-hidden bg-[#FFFFFF] dark:bg-[#151515] ${
        isInActiveConversation ? '' : 'pb-20'
      } text-[#151515] dark:text-[#FFFFFF] transition-colors`}
      dir={isRTL ? 'rtl' : 'ltr'}
    >
      {!isRealisationsOpen ? (
        <>
      {!isEdgeToEdgeProfile ? <WebBackgroundEffects /> : null}

      <main
        className={
          isInActiveConversation
            ? 'relative mx-auto w-full lg:py-4'
            : isEdgeToEdgeProfile
              ? 'relative w-full'
              : isChatList
                ? 'relative mx-auto w-full max-w-4xl pt-2 sm:px-6 sm:pt-5'
                : 'relative mx-auto w-full max-w-5xl px-4 pt-3.5 sm:px-6 sm:pt-5'
        }
      >
        <SungaScreenTransition transitionKey={safeRoute}>
        {!isRealisationsOpen && safeRoute === 'dashboard' ? (
          showSetupAssistant ? (
            <WebProviderSetupAssistant
              profile={profile}
              warnings={registrationWarnings}
              onGoToProfile={() => {
                onDismissSetupAssistant();
                onSelectRoute('profile');
              }}
              onGoToHome={() => {
                onDismissSetupAssistant();
                onSelectRoute('dashboard');
              }}
            />
          ) : (
            <ProviderDashboard
              profile={profile}
              servicesCount={services.length}
              areasCount={areas.length}
              isAbsenceEnabled={absenceSettings.enabled}
              earnings={earnings}
              isLoadingData={isWorkspaceLoading}
              warnings={workspaceWarnings}
              onNavigateRoute={onSelectRoute}
              onOpenWorkspaceTab={(tab) => {
                setWorkspaceTab(tab);
                onSelectRoute('services');
              }}
              onOpenSungaOne={(screen) => setS1ModalScreen(screen ?? 'apercu_home')}
              onOpenLive={() => {
                setLiveInitialTab('mine');
                setIsLiveOpen(true);
              }}
              onOpenCayoAi={() => openCayoAiCenter('overview')}
              cayoAiIsActive={cayoAi.profile.isActive}
              cayoAiHandoffsCount={cayoAi.handoffConversations.length}
            />
          )
        ) : null}

        {!isRealisationsOpen && safeRoute === 'cayo_ai' ? (
          <CayoAiControlCenter
            cayoAi={cayoAi}
            conversations={cayoAiConversations}
            initialTab={cayoAiInitialTab}
            onBack={() => onSelectRoute('dashboard')}
            onOpenConversation={(conversationId) => {
              onOpenConversation(conversationId);
              onSelectRoute('chat');
            }}
          />
        ) : null}

        {!isRealisationsOpen && safeRoute === 'notifications' ? (
          <NotificationsCenterSheet
            variant="inline"
            isOpen
            role="provider"
            notifications={notifications.notifications}
            unreadCount={notifications.unreadCount}
            syncState={notifications.syncState}
            error={notifications.error}
            actionError={notifications.actionError}
            onClose={() => onSelectRoute('dashboard')}
            onRetry={() => void notifications.refresh()}
            onMarkAsRead={notifications.markAsRead}
            onMarkAllAsRead={notifications.markAllAsRead}
            onDismissActionError={notifications.clearActionError}
            onNavigate={handleNotificationNavigate}
          />
        ) : null}

        {!isRealisationsOpen && safeRoute === 'services' ? (
          <ProviderWorkspaceViews
            role={role}
            profile={profile}
            activeTab={workspaceTab}
            onChangeTab={setWorkspaceTab}
            services={services}
            onChangeServices={setServices}
            areas={areas}
            onChangeAreas={setAreas}
            categories={categories}
            absenceSettings={absenceSettings}
            onChangeAbsenceSettings={setAbsenceSettings}
            earnings={earnings}
            onUpdateProfile={onUpdateProfile}
            onOpenMissionDetail={(missionId) => {
              onOpenMissionDetail(missionId);
              onSelectRoute('missions');
            }}
            isLoadingData={isWorkspaceLoading}
            warnings={workspaceWarnings}
          />
        ) : null}

        {!isRealisationsOpen && safeRoute === 'missions' ? (
          <WebMissionsScreen
            onBack={() => onSelectRoute('dashboard')}
            initialMissionId={pendingOpenMissionId}
            onClearInitialMission={onClearInitialMission}
            clientParticipant={providerParticipant}
            lockedRole="provider"
          />
        ) : null}

        {!isRealisationsOpen && safeRoute === 'chat' ? (
          <WebChatScreen
            conversations={conversations}
            activeConversationId={activeConversationId}
            isRemoteMode={isRemoteChatMode}
            hasMoreMessages={
              activeConversationId
                ? Boolean(chatPaginationByConv[activeConversationId]?.hasMore)
                : false
            }
            isLoadingOlder={
              activeConversationId
                ? Boolean(chatPaginationByConv[activeConversationId]?.isLoading)
                : false
            }
            onLoadOlderMessages={
              activeConversationId && isRemoteChatMode
                ? () => {
                    const cursor =
                      chatPaginationByConv[activeConversationId]?.nextCursor ?? null;
                    if (cursor) {
                      onLoadOlderMessages(activeConversationId, cursor);
                    }
                  }
                : undefined
            }
            isLoading={!chatLoaded}
            loadError={chatLoadError}
            actionError={chatActionError}
            translationsByMessageId={messageTranslations}
            activeSuspension={messagingSuspension}
            onSuspensionExpired={onMessagingSuspensionExpired}
            onDismissActionError={onDismissChatActionError}
            onRetryLoad={onRetryLoadChat}
            onOpenConversation={onOpenConversation}
            onCloseConversation={onCloseConversation}
            onSendMessage={onSendMessage}
            onMarkAsRead={onMarkChatAsRead}
            onToggleArchive={onToggleArchive}
            onDeleteConversation={onDeleteConversation}
            onToggleMute={onToggleMute}
            onStartChatWithProvider={onStartChatWithProvider}
            onOpenProviderProfile={(prov) => setSelectedProvider(prov)}
            onOpenMissionDetail={(missionId) => {
              onOpenMissionDetail(missionId);
              onSelectRoute('missions');
            }}
            onRequestSignedUrl={onRequestSignedUrl}
            pulseByConversationId={pulseByConversationId}
            onPeerPulseChange={onPeerPulseChange}
            cayoAi={cayoAiChatIntegration}
            currentUserId={profile.authUserId ?? null}
          />
        ) : null}

        {!isRealisationsOpen && safeRoute === 'profile' ? (
          <WebProfileScreen
            profile={{ ...profile, isVisitor: false, accountType: 'provider' }}
            allowRoleSwitch={false}
            onUpdateProfile={onUpdateProfile}
            onSignOutToLogin={onSignOut}
            pendingMissionsCount={pendingMissionsCount}
            onOpenMissions={() => onSelectRoute('missions')}
            onOpenSettings={() => onSelectRoute('settings')}
            onOpenMissionDetail={(missionId) => {
              onOpenMissionDetail(missionId);
              onSelectRoute('missions');
            }}
            onOpenProviderWorkspace={() => {
              setWorkspaceTab('services');
              onSelectRoute('services');
            }}
              onOpenRealisations={() => {
                setRealisationsAction('list');
                setIsRealisationsOpen(true);
              }}
              onStartDirectChatFromQr={onStartDirectChatFromQr}
            />
          ) : null}

        {!isRealisationsOpen && safeRoute === 'settings' ? (
          <WebSettingsScreen
            onBackToLogin={onSignOut}
            onOpenMissions={() => onSelectRoute('missions')}
            clientParticipant={providerParticipant}
            pendingMissionsCount={pendingMissionsCount}
            lockedRole="provider"
            profile={profile}
            onUpdateProfile={onUpdateProfile}
            onOpenProviderWorkspace={() => {
              setWorkspaceTab('services');
              onSelectRoute('services');
            }}
            onOpenRealisations={() => {
              setRealisationsAction('list');
              setIsRealisationsOpen(true);
            }}
            onOpenSungaOne={(screen) => setS1ModalScreen(screen ?? 'apercu_home')}
            onOpenProfile={() => onSelectRoute('profile')}
          />
        ) : null}
        </SungaScreenTransition>
      </main>
        </>
      ) : null}

      {toastMessage ? (
        <div
          role="status"
          aria-live="polite"
          className="sunga-panel-enter fixed top-4 right-4 z-[70] flex max-w-sm items-center gap-2.5 rounded-2xl border border-[#EAEAE8] dark:border-[#2E2E2B] bg-[#FFFFFF] dark:bg-[#1C1C1B] px-4 py-3 text-[0.875rem] font-semibold text-[#151515] dark:text-[#FFFFFF] shadow-xl"
        >
          <span className="flex-1">{toastMessage}</span>
          <button
            type="button"
            onClick={onClearToast}
            aria-label="Fermer la notification"
            className="cursor-pointer rounded-lg px-2 py-0.5 text-[0.75rem] font-bold text-[#151515] dark:text-[#FFFFFF] hover:bg-[#FFF4EB] dark:hover:bg-[#241B14]"
          >
            OK
          </button>
        </div>
      ) : null}

      {!isInActiveConversation && !isRealisationsOpen ? (
        <ProviderNavigation
          activeRoute={
            safeRoute === 'settings'
              ? 'profile'
              : safeRoute === 'services' || safeRoute === 'missions' || safeRoute === 'cayo_ai'
                ? 'dashboard'
                : safeRoute
          }
          onSelectRoute={(next) => {
            closeCreateMenuImmediately();
            setIsRealisationsOpen(false);
            if (next !== 'chat') {
              onCloseConversation();
            }
            onSelectRoute(next);
          }}
          onOpenCreateMenu={() => {
            if (isCreateMenuOpen && !isCreateMenuClosing) {
              closeCreateMenuSmoothly();
            } else {
              openCreateMenu();
            }
          }}
          isCreateMenuOpen={isCreateMenuOpen && !isCreateMenuClosing}
          unreadChatCount={unreadChatCount}
          unreadNotificationsCount={notifications.unreadCount}
        />
      ) : null}

      {isRealisationsOpen ? (
        <ProviderRealisationsScreen
          providerId={profile.authUserId ?? null}
          providerRole={role}
          providerName={
            profile.providerDetails.displayName ||
            [profile.firstName, profile.lastName].filter(Boolean).join(' ') ||
            'Prestataire SUNGA'
          }
          providerAvatarUrl={profile.avatarPublicUrl ?? null}
          availableServices={services.map((s) => ({ id: s.id, title: s.title }))}
          initialAction={realisationsAction}
          onBack={() => {
            setIsRealisationsOpen(false);
            onSelectRoute('dashboard');
          }}
          onRequireLogin={onSignOut}
        />
      ) : null}

      {isLiveOpen ? (
        <ProviderLiveScreen
          currentUserId={profile.authUserId ?? null}
          accountType={role === 'provider' ? 'provider' : 'client'}
          providerName={
            profile.providerDetails.displayName ||
            [profile.firstName, profile.lastName].filter(Boolean).join(' ') ||
            'Prestataire SUNGA'
          }
          initialTab={liveInitialTab}
          onBack={() => setIsLiveOpen(false)}
        />
      ) : null}

      {s1ModalScreen ? (
        <WebS1CenterScreen
          profile={profile}
          initialScreen={s1ModalScreen}
          onClose={() => setS1ModalScreen(null)}
          onUpdateProfile={onUpdateProfile}
        />
      ) : null}

      <WebProviderDetailModal
        provider={selectedProvider}
        viewerUserId={profile.authUserId ?? null}
        onRequireLogin={onSignOut}
        onClose={() => setSelectedProvider(null)}
        onStartChat={(prov) => {
          setSelectedProvider(null);
          onStartChatWithProvider(prov);
        }}
        isFavorite={false}
      />

      {isCreateMenuOpen && role === 'provider' ? (
        <div
          className={`fixed inset-0 z-50 flex items-end justify-center bg-[#151515]/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4 ${
            isCreateMenuClosing ? 'sunga-backdrop-exit' : 'sunga-backdrop-enter'
          }`}
          onClick={closeCreateMenuSmoothly}
          role="dialog"
          aria-modal="true"
          aria-labelledby="provider-create-menu-title"
          data-testid="provider-create-menu"
        >
          <div
            className={`w-full max-w-md rounded-t-3xl border border-[#EAEAE6] bg-[#FFFFFF] p-5 pb-7 text-[#151515] shadow-2xl dark:border-[#2E2E2B] dark:bg-[#1C1C1B] dark:text-[#FFFFFF] sm:rounded-3xl sm:pb-5 ${
              isCreateMenuClosing ? 'sunga-sheet-exit' : 'sunga-sheet-enter'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2
                id="provider-create-menu-title"
                className="text-[1.0625rem] font-extrabold tracking-[-0.015em]"
              >
                Créer
              </h2>
              <button
                type="button"
                onClick={closeCreateMenuSmoothly}
                aria-label="Fermer le menu de création"
                className="sunga-pressable flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#F4F4F1] text-[#151515] transition-colors hover:bg-[#EAEAE6] dark:bg-[#2A2A27] dark:text-[#FFFFFF] dark:hover:bg-[#353532]"
              >
                <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                data-testid="provider-create-action-video"
                onClick={() => {
                  closeCreateMenuImmediately();
                  if (!canCreateContent) {
                    void onSignOut();
                    return;
                  }
                  setRealisationsAction('publish');
                  setIsRealisationsOpen(true);
                }}
                className="sunga-pressable flex min-h-[64px] w-full cursor-pointer items-center gap-3.5 rounded-2xl border border-[#EFEFEB] bg-[#FAFAF8] px-4 py-3 text-left transition-colors hover:border-[#FF7A00] hover:bg-[#FFF4EB] dark:border-[#2E2E2B] dark:bg-[#232321] dark:hover:border-[#FF7A00] dark:hover:bg-[#2B2017]"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FF7A00] text-[#FFFFFF]">
                  <Video className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.9375rem] font-bold leading-snug text-[#151515] dark:text-[#FFFFFF]">
                    Publier une vidéo
                  </span>
                  <span className="block text-[0.75rem] font-medium text-[#6B6B68] dark:text-[#A3A3A0]">
                    Ajouter une réalisation photo ou vidéo
                  </span>
                </span>
              </button>

              <button
                type="button"
                data-testid="provider-create-action-live"
                onClick={() => {
                  closeCreateMenuImmediately();
                  if (!canCreateContent) {
                    void onSignOut();
                    return;
                  }
                  setLiveInitialTab('prepare');
                  setIsLiveOpen(true);
                }}
                className="sunga-pressable flex min-h-[64px] w-full cursor-pointer items-center gap-3.5 rounded-2xl border border-[#EFEFEB] bg-[#FAFAF8] px-4 py-3 text-left transition-colors hover:border-[#FF7A00] hover:bg-[#FFF4EB] dark:border-[#2E2E2B] dark:bg-[#232321] dark:hover:border-[#FF7A00] dark:hover:bg-[#2B2017]"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#151515] text-[#FF7A00] dark:bg-[#2C2C2A]">
                  <Radio className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.9375rem] font-bold leading-snug text-[#151515] dark:text-[#FFFFFF]">
                    Programmer ou lancer un Live
                  </span>
                  <span className="block text-[0.75rem] font-medium text-[#6B6B68] dark:text-[#A3A3A0]">
                    Démarrer ou planifier votre direct SUNGA Live
                  </span>
                </span>
              </button>

              <button
                type="button"
                data-testid="provider-create-action-realisations"
                onClick={() => {
                  closeCreateMenuImmediately();
                  setRealisationsAction('list');
                  setIsRealisationsOpen(true);
                }}
                className="sunga-pressable flex min-h-[64px] w-full cursor-pointer items-center gap-3.5 rounded-2xl border border-[#EFEFEB] bg-[#FAFAF8] px-4 py-3 text-left transition-colors hover:border-[#FF7A00] hover:bg-[#FFF4EB] dark:border-[#2E2E2B] dark:bg-[#232321] dark:hover:border-[#FF7A00] dark:hover:bg-[#2B2017]"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFF4EB] text-[#FF7A00] dark:bg-[#2B2017]">
                  <FolderOpen className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.9375rem] font-bold leading-snug text-[#151515] dark:text-[#FFFFFF]">
                    Mes réalisations
                  </span>
                  <span className="block text-[0.75rem] font-medium text-[#6B6B68] dark:text-[#A3A3A0]">
                    Gérer et consulter vos publications existantes
                  </span>
                </span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
