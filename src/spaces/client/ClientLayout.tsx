import React, { useCallback, useEffect, useState } from 'react';
import {
  DemoConversation,
  DemoProvider,
  ServiceCategoryId,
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
import { MissionParticipant } from '../../missions/missionTypes';
import {
  LocalClientReview,
  ProviderSearchFilters,
} from '../../utils/sungaLogic';
import { fetchPublicProviderById } from '../../services/providerService';
import {
  consumePendingVideoReturn,
  DiscoverVideoFeed,
  TopRatedProvidersScreen,
} from '../../video';
import { WebChatScreen } from '../../components/main/WebChatScreen';
import { WebProfileScreen } from '../../components/main/WebProfileScreen';
import { WebProviderDetailModal } from '../../components/main/WebProviderDetailModal';
import { WebSearchScreen } from '../../components/main/WebSearchScreen';
import { WebSettingsScreen } from '../../components/main/WebSettingsScreen';
import { WebBackgroundEffects } from '../../components/WebBackgroundEffects';
import {
  AuthoritativeSpaceRole,
  guardSpaceAccess,
} from '../shared/roleAccess';
import { ClientDashboard } from './ClientDashboard';
import { ClientNavigation } from './ClientNavigation';
import { ClientRouteId, resolveClientRoute } from './ClientRoutes';
import { SungaSystemStateScreen } from '../../systemStates';
import {
  NotificationNavigationTarget,
  NotificationsCenterSheet,
  useNotifications,
} from '../../notifications';

export interface ClientLayoutProps {
  role: AuthoritativeSpaceRole;
  profile: UserProfileState;
  isRTL: boolean;
  activeRoute: ClientRouteId;
  onSelectRoute: (route: ClientRouteId) => void;
  searchFilters: ProviderSearchFilters;
  onChangeSearchFilters: (filters: ProviderSearchFilters) => void;
  onHomeSearch: (query: string, categoryId?: ServiceCategoryId) => void;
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
  // Profile & Client reviews/favorites
  onUpdateProfile: (next: UserProfileState) => void;
  onSignOut: () => Promise<void> | void;
  onNavigateToLogin: () => void;
  onNavigateToRegister: () => void;
  favoriteProviderIds: readonly string[];
  onToggleFavoriteProvider: (providerId: string) => void;
  clientReviews: readonly LocalClientReview[];
  onAddClientReview: (input: {
    missionId: string;
    providerId: string;
    providerName: string;
    providerProfession: string;
    rating: number;
    comment: string;
  }) => { error?: string };
  onStartDirectChatFromQr: (
    resolved: QrResolvedProfile,
  ) => Promise<{ success: boolean; error?: string }>;
  // Missions & Settings
  isMissionsOpen: boolean;
  pendingOpenMissionId: string | null;
  onOpenMissions: (missionId?: string) => void;
  onCloseMissions: () => void;
  onClearInitialMission: () => void;
  clientParticipant: MissionParticipant;
  pendingMissionsCount: number;
  selectedProvider: DemoProvider | null;
  onSelectProvider: (provider: DemoProvider | null) => void;
  missionRequestProvider: DemoProvider | null;
  onOpenMissionRequest: (provider: DemoProvider | null) => void;
  onCreateMissionSubmit: (
    payload: import('../../missions/missionTypes').CreateMissionInput,
  ) => import('../../missions/missionTypes').MissionOperationResult;
  toastMessage: string | null;
  onClearToast: () => void;
}

export const ClientLayout: React.FC<ClientLayoutProps> = ({
  role,
  profile,
  isRTL,
  activeRoute,
  onSelectRoute,
  searchFilters,
  onChangeSearchFilters,
  onHomeSearch,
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
  onUpdateProfile,
  onSignOut,
  onNavigateToLogin,
  onNavigateToRegister,
  favoriteProviderIds,
  onToggleFavoriteProvider,
  clientReviews,
  onAddClientReview,
  onStartDirectChatFromQr,
  onCloseMissions,
  selectedProvider,
  onSelectProvider,
}) => {
  const [clientSubView, setClientSubView] = useState<'none' | 'discover' | 'top_rated'>('none');
  const [discoverInitialMediaId, setDiscoverInitialMediaId] = useState<string | null>(null);
  const [discoverInitialHashtag, setDiscoverInitialHashtag] = useState<string | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [pendingEditProfile, setPendingEditProfile] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const notifications = useNotifications();

  const handleNotificationNavigate = useCallback(
    (target: NotificationNavigationTarget) => {
      if (target.kind !== 'client_route') return;
      setClientSubView('none');
      onCloseMissions();
      if (target.route !== 'chat') {
        onCloseConversation();
      }
      onSelectRoute(target.route);
      if (target.route === 'chat' && target.conversationId) {
        onOpenConversation(target.conversationId);
      }
    },
    [onCloseConversation, onCloseMissions, onOpenConversation, onSelectRoute],
  );

  // Après connexion d'un visiteur depuis une vidéo, rouvrir automatiquement la même vidéo
  useEffect(() => {
    if (role === 'visitor' || !profile.authUserId) return;
    const pending = consumePendingVideoReturn();
    if (pending && pending.source === 'discover') {
      setDiscoverInitialMediaId(pending.mediaId);
      setClientSubView('discover');
    }
  }, [role, profile.authUserId]);

  const resolveAndRunProviderAction = useCallback(
    async (providerId: string, action: (provider: DemoProvider) => void) => {
      setLookupError(null);
      const res = await fetchPublicProviderById(providerId);
      if (!res.provider) {
        setLookupError(res.error || 'Ce profil prestataire est momentanément indisponible.');
        return;
      }
      action(res.provider);
    },
    [],
  );

  const spaceCheck = guardSpaceAccess('client_space', role);
  if (!spaceCheck.allowed) {
    return (
      <SungaSystemStateScreen
        stateId="access_denied"
        payload={{
          role,
          onPrimary: () => onSelectRoute('home'),
          secondaryLabel: 'Se déconnecter',
          onSecondary: onSignOut,
        }}
      />
    );
  }

  const resolved = resolveClientRoute(activeRoute, role);
  const safeRoute = resolved.route;
  const isInActiveConversation = safeRoute === 'chat' && Boolean(activeConversationId);
  const isChatList = safeRoute === 'chat' && !activeConversationId;
  const isEdgeToEdgeProfile = safeRoute === 'profile' && role !== 'visitor';
  const isEdgeToEdgeSettings = safeRoute === 'settings';
  const currentUserDisplayName =
    [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim() || 'Client SUNGA';

  return (
    <div
      className={`relative min-h-dvh w-full overflow-x-hidden bg-[#FFFFFF] dark:bg-[#151515] ${
        isInActiveConversation ? '' : 'pb-20'
      } text-[#151515] dark:text-[#FFFFFF] transition-colors`}
      dir={isRTL ? 'rtl' : 'ltr'}
    >
      {!isEdgeToEdgeSettings ? <WebBackgroundEffects /> : null}

      <main
        className={
          isInActiveConversation
            ? 'relative mx-auto w-full lg:py-4'
            : isEdgeToEdgeProfile || isEdgeToEdgeSettings
              ? 'relative mx-auto w-full'
              : isChatList
                ? 'relative mx-auto w-full max-w-4xl pt-2 sm:px-6 sm:pt-5'
                : 'relative mx-auto w-full max-w-5xl px-4 pt-3.5 sm:px-6 sm:pt-5'
        }
      >
        {lookupError ? (
          <div
            role="alert"
            className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-[#F1B8BE] bg-[#FCEBEC] px-3.5 py-2.5 text-[0.8125rem] text-[#842029]"
          >
            <span>{lookupError}</span>
            <button
              type="button"
              onClick={() => setLookupError(null)}
              className="cursor-pointer font-bold"
            >
              OK
            </button>
          </div>
        ) : null}

        {clientSubView === 'discover' ? (
          <DiscoverVideoFeed
            currentUserId={role === 'visitor' ? null : (profile.authUserId ?? null)}
            currentUserName={currentUserDisplayName}
            currentUserAvatarUrl={profile.avatarPublicUrl ?? null}
            initialMediaId={discoverInitialMediaId}
            initialHashtag={discoverInitialHashtag}
            mediaTypes={['video', 'photo']}
            onBack={() => {
              setDiscoverInitialMediaId(null);
              setDiscoverInitialHashtag(null);
              setClientSubView('none');
            }}
            onOpenTopRated={() => setClientSubView('top_rated')}
            onOpenProviderProfile={(providerId) =>
              void resolveAndRunProviderAction(providerId, (prov) => onSelectProvider(prov))
            }
            onContactProvider={(providerId) =>
              void resolveAndRunProviderAction(providerId, (prov) => onStartChatWithProvider(prov))
            }
            onRequireLogin={onNavigateToLogin}
          />
        ) : null}

        {safeRoute === 'home' && clientSubView === 'top_rated' ? (
          <TopRatedProvidersScreen
            onBack={() => setClientSubView('none')}
            onSelectProvider={(providerId) =>
              void resolveAndRunProviderAction(providerId, (prov) => onSelectProvider(prov))
            }
          />
        ) : null}

        {safeRoute === 'home' && clientSubView === 'none' ? (
          <ClientDashboard
            firstName={profile.firstName}
            userCommune={profile.commune}
            userQuartier={profile.quartier}
            currentUserId={role === 'visitor' ? null : (profile.authUserId ?? null)}
            isVisitor={role === 'visitor'}
            onSearchSubmit={onHomeSearch}
            onSelectProvider={(prov) => onSelectProvider(prov)}
            onContactProvider={(prov) => onStartChatWithProvider(prov)}
            onRequireLogin={onNavigateToLogin}
            onOpenSearch={() => onSelectRoute('search')}
            onOpenNotifications={
              role !== 'visitor' ? () => setIsNotificationsOpen(true) : undefined
            }
            unreadNotificationsCount={role !== 'visitor' ? notifications.unreadCount : 0}
            onOpenDiscoveryMedia={(mediaId) => {
              setDiscoverInitialHashtag(null);
              setDiscoverInitialMediaId(mediaId);
              setClientSubView('discover');
            }}
          />
        ) : null}

        {safeRoute === 'search' && clientSubView !== 'discover' ? (
          <WebSearchScreen
            filters={searchFilters}
            currentUserId={role === 'visitor' ? null : (profile.authUserId ?? null)}
            onChangeFilters={onChangeSearchFilters}
            onSelectProvider={(prov) => onSelectProvider(prov)}
            onOpenDiscoveryMedia={(mediaId, hashtag) => {
              setDiscoverInitialMediaId(mediaId);
              setDiscoverInitialHashtag(hashtag ?? null);
              setClientSubView('discover');
            }}
            onBack={() => onSelectRoute('home')}
          />
        ) : null}

        {safeRoute === 'chat' ? (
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
            onFindProvider={() => onSelectRoute('search')}
            onOpenProviderProfile={(prov) => onSelectProvider(prov)}
            onRequestSignedUrl={onRequestSignedUrl}
            pulseByConversationId={pulseByConversationId}
            onPeerPulseChange={onPeerPulseChange}
            currentUserId={profile.authUserId ?? null}
          />
        ) : null}

        {safeRoute === 'profile' ? (
          <WebProfileScreen
            profile={
              role === 'visitor'
                ? { ...profile, isVisitor: true, accountType: 'client' }
                : { ...profile, isVisitor: false, accountType: 'client' }
            }
            allowRoleSwitch={false}
            onUpdateProfile={onUpdateProfile}
            onSignOutToLogin={onSignOut}
            onNavigateToLogin={onNavigateToLogin}
            onNavigateToRegister={onNavigateToRegister}
            onBack={() => onSelectRoute('home')}
            onOpenSettings={() => onSelectRoute('settings')}
            initialEditOpen={pendingEditProfile}
            onInitialEditConsumed={() => setPendingEditProfile(false)}
            favoriteProviderIds={favoriteProviderIds}
            onToggleFavoriteProvider={onToggleFavoriteProvider}
            onSelectProvider={(prov) => onSelectProvider(prov)}
            onExploreSearch={() => onSelectRoute('search')}
            clientReviews={clientReviews}
            onAddClientReview={onAddClientReview}
            onStartDirectChatFromQr={onStartDirectChatFromQr}
          />
        ) : null}

        {safeRoute === 'settings' ? (
          <WebSettingsScreen
            onBackToLogin={onSignOut}
            profile={
              role === 'visitor'
                ? undefined
                : { ...profile, isVisitor: false, accountType: 'client' }
            }
            onUpdateProfile={onUpdateProfile}
            onOpenProfile={() => {
              setPendingEditProfile(true);
              onSelectRoute('profile');
            }}
            onOpenLogin={onNavigateToLogin}
            onOpenRegister={onNavigateToRegister}
            lockedRole="client"
          />
        ) : null}
      </main>

      {!isInActiveConversation && clientSubView !== 'discover' ? (
        <ClientNavigation
          activeRoute={safeRoute}
          onSelectRoute={(next) => {
            if (next !== 'home') {
              setClientSubView('none');
            }
            if (next === 'home' && clientSubView !== 'none') {
              setClientSubView('none');
            }
            if (next !== 'chat') {
              onCloseConversation();
            }
            onCloseMissions();
            onSelectRoute(next);
          }}
          unreadChatCount={unreadChatCount}
        />
      ) : null}

      <WebProviderDetailModal
        provider={selectedProvider}
        viewerUserId={role === 'visitor' ? null : (profile.authUserId ?? null)}
        onRequireLogin={onNavigateToLogin}
        onClose={() => onSelectProvider(null)}
        onStartChat={onStartChatWithProvider}
        isFavorite={
          selectedProvider
            ? favoriteProviderIds.includes(selectedProvider.id)
            : false
        }
        onToggleFavorite={onToggleFavoriteProvider}
      />

      {role !== 'visitor' ? (
        <NotificationsCenterSheet
          isOpen={isNotificationsOpen}
          role="client"
          notifications={notifications.notifications}
          unreadCount={notifications.unreadCount}
          syncState={notifications.syncState}
          error={notifications.error}
          actionError={notifications.actionError}
          onClose={() => setIsNotificationsOpen(false)}
          onRetry={() => void notifications.refresh()}
          onMarkAsRead={notifications.markAsRead}
          onMarkAllAsRead={notifications.markAllAsRead}
          onDismissActionError={notifications.clearActionError}
          onNavigate={handleNotificationNavigate}
        />
      ) : null}
    </div>
  );
};
