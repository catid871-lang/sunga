import React from 'react';
import { DemoProvider, ServiceCategoryId } from '../../data/sungaMockData';
import { WebHomeScreen } from '../../components/main/WebHomeScreen';

interface ClientDashboardProps {
  firstName?: string;
  userCommune?: string;
  userQuartier?: string;
  currentUserId?: string | null;
  isVisitor?: boolean;
  onSearchSubmit: (query: string, categoryId?: ServiceCategoryId) => void;
  onSelectProvider: (provider: DemoProvider) => void;
  onContactProvider?: (provider: DemoProvider) => void;
  onRequireLogin?: () => void;
  onOpenSearch: () => void;
  onOpenDiscoveryMedia?: (mediaId: string) => void;
  onOpenNotifications?: () => void;
  unreadNotificationsCount?: number;
}

export const ClientDashboard: React.FC<ClientDashboardProps> = ({
  firstName,
  userCommune,
  userQuartier,
  currentUserId = null,
  onSearchSubmit,
  onSelectProvider,
  onContactProvider,
  onRequireLogin,
  onOpenSearch,
  onOpenDiscoveryMedia,
  onOpenNotifications,
  unreadNotificationsCount = 0,
}) => {
  return (
    <WebHomeScreen
      firstName={firstName}
      userCommune={userCommune}
      userQuartier={userQuartier}
      currentUserId={currentUserId}
      onSearchSubmit={onSearchSubmit}
      onExploreSearch={onOpenSearch}
      onOpenDiscoveryMedia={onOpenDiscoveryMedia}
      onOpenNotifications={onOpenNotifications}
      unreadNotificationsCount={unreadNotificationsCount}
      onSelectProvider={onSelectProvider}
      onContactProvider={onContactProvider}
      onRequireLogin={onRequireLogin}
    />
  );
};
