import React, { useMemo, useState } from 'react';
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
import { RegisterScreen } from './RegisterScreen';
import { ChatScreen } from './screens/ChatScreen';
import { HomeScreen } from './screens/HomeScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { SearchScreen } from './screens/SearchScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { SungaI18nProvider } from '../i18n';
import { SungaThemeProvider } from '../theme/ThemeContext';
import { SUNGA_COLORS } from './theme/colors';

type RootFlow = 'login' | 'register' | 'main';

/**
 * Point d'assemblage complet SUNGA (React Native + Expo + TypeScript) :
 * - Préserve Connexion et Inscription
 * - Connecte la navigation inférieure persistante à 5 onglets
 * - Partage l'état local en mémoire (profil, recherche, filtres, messagerie)
 */
const SungaAppContent: React.FC<{ initialFlow?: RootFlow }> = ({
  initialFlow = 'login',
}) => {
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

  const unreadChatCount = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unreadCount, 0),
    [conversations],
  );

  if (flow === 'login') {
    return (
      <LoginScreen
        onNavigateToRegister={() => setFlow('register')}
        onAuthDemoSuccess={(seed) => {
          setProfile((prev) => ({
            ...prev,
            dialCode: seed.dialCode,
            phoneDigits: seed.phoneDigits,
          }));
          setActiveTab('home');
          setFlow('main');
        }}
      />
    );
  }

  if (flow === 'register') {
    return (
      <RegisterScreen
        onNavigateToLogin={() => setFlow('login')}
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
              onSignOutToLogin={() => setFlow('login')}
            />
          ) : null}

          {activeTab === 'settings' ? (
            <SettingsScreen onBackToLogin={() => setFlow('login')} />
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
