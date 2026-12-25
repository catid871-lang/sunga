import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DemoConversation } from '../../data/sungaMockData';
import {
  SungaGuardSendOutcome,
  SungaGuardSuspensionInfo,
} from '../../chat/sungaGuard';
import { filterConversations } from '../../utils/sungaLogic';
import { ConversationItem } from '../components/ConversationItem';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS } from '../theme/typography';
import { ChatConversationScreen } from './ChatConversationScreen';

interface ChatScreenProps {
  conversations: readonly DemoConversation[];
  activeConversationId: string | null;
  activeSuspension?: SungaGuardSuspensionInfo | null;
  onSuspensionExpired?: () => void;
  onOpenConversation: (conversationId: string) => void;
  onCloseConversation: () => void;
  onSendMessage: (
    conversationId: string,
    text: string,
    clientRequestId?: string,
  ) => Promise<SungaGuardSendOutcome | void> | SungaGuardSendOutcome | void;
}

/**
 * Écran Messages (React Native) :
 * - Affiche la liste des conversations avec recherche et filtres Tous / Non lus.
 * - Bascule en mode conversation plein écran dès qu'un échange est sélectionné (masquant la navigation principale).
 */
export const ChatScreen: React.FC<ChatScreenProps> = ({
  conversations,
  activeConversationId,
  activeSuspension = null,
  onSuspensionExpired,
  onOpenConversation,
  onCloseConversation,
  onSendMessage,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'unread'>('all');

  const filteredConversations = useMemo(
    () => filterConversations(conversations, searchQuery, filterTab),
    [conversations, filterTab, searchQuery],
  );

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [activeConversationId, conversations],
  );

  // Situation B : Conversation ouverte en plein écran
  if (activeConversation) {
    return (
      <ChatConversationScreen
        conversation={activeConversation}
        activeSuspension={activeSuspension}
        onSuspensionExpired={onSuspensionExpired}
        onBack={onCloseConversation}
        onSendMessage={onSendMessage}
      />
    );
  }

  // Situation A : Liste des conversations
  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title}>Messages</Text>
      <Text style={styles.subtitle}>
        Messagerie locale de démonstration (aucun envoi serveur).
      </Text>

      {/* Barre de recherche */}
      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={20} color={SUNGA_SURFACES.textMuted} />
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Rechercher une conversation..."
          placeholderTextColor={SUNGA_SURFACES.placeholder}
          selectionColor={SUNGA_COLORS.orangePrimary}
          style={styles.searchInput}
        />
      </View>

      {/* Filtres Tous / Non lus */}
      <View style={styles.filterTabs}>
        <Pressable
          onPress={() => setFilterTab('all')}
          style={[styles.filterTab, filterTab === 'all' && styles.filterTabActive]}
          accessibilityRole="button"
          accessibilityState={{ selected: filterTab === 'all' }}
        >
          <Text
            style={[
              styles.filterTabText,
              filterTab === 'all' && styles.filterTabTextActive,
            ]}
          >
            Tous
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setFilterTab('unread')}
          style={[styles.filterTab, filterTab === 'unread' && styles.filterTabActive]}
          accessibilityRole="button"
          accessibilityState={{ selected: filterTab === 'unread' }}
        >
          <Text
            style={[
              styles.filterTabText,
              filterTab === 'unread' && styles.filterTabTextActive,
            ]}
          >
            Non lus
          </Text>
        </Pressable>
      </View>

      {filteredConversations.map((conv) => (
        <ConversationItem
          key={conv.id}
          conversation={conv}
          onPress={(item) => onOpenConversation(item.id)}
        />
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 28,
  },
  title: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 28,
    lineHeight: 34,
    color: SUNGA_COLORS.black,
  },
  subtitle: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 16,
    lineHeight: 22,
    color: SUNGA_SURFACES.textSecondary,
    marginTop: 6,
    marginBottom: 16,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.inputBg,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    minHeight: 46,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 16,
    color: SUNGA_COLORS.black,
  },
  filterTabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16,
  },
  filterTab: {
    minHeight: 44,
    paddingHorizontal: 20,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.cardBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterTabActive: {
    borderColor: SUNGA_COLORS.orangeBright,
    backgroundColor: SUNGA_COLORS.orangePrimary,
  },
  filterTabText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 15,
    color: SUNGA_COLORS.black,
  },
  filterTabTextActive: {
    fontFamily: SUNGA_FONTS.bold,
    color: SUNGA_COLORS.white,
  },
});
