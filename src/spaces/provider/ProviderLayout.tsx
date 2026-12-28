import React, { useEffect, useMemo, useState } from 'react';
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
  const [workspaceWarnings, setWorkspaceWarnings] = useState<string[]>([]);
  const [s1ModalScreen, setS1ModalScreen] = useState<S1ScreenId | null>(null);
  const [isRealisationsOpen, setIsRealisationsOpen] = useState(false);
  const [isLiveOpen, setIsLiveOpen] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<DemoProvider | null>(null);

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
              onOpenRealisations={() => setIsRealisationsOpen(true)}
              onOpenLive={() => setIsLiveOpen(true)}
            />
          )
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
            onOpenMissionDetail={(missionId) => {
              onOpenMissionDetail(missionId);
              onSelectRoute('missions');
            }}
            onOpenProviderWorkspace={() => {
              setWorkspaceTab('services');
              onSelectRoute('services');
            }}
            onOpenRealisations={() => setIsRealisationsOpen(true)}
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
            onOpenRealisations={() => setIsRealisationsOpen(true)}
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
          activeRoute={safeRoute === 'settings' ? null : safeRoute}
          onSelectRoute={(next) => {
            setIsRealisationsOpen(false);
            if (next !== 'chat') {
              onCloseConversation();
            }
            onSelectRoute(next);
          }}
          unreadChatCount={unreadChatCount}
          pendingMissionsCount={pendingMissionsCount}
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
    </div>
  );
};
