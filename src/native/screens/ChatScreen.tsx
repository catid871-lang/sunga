import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DemoConversation } from '../../data/sungaMockData';
import { filterConversations } from '../../utils/sungaLogic';
import { ConversationItem } from '../components/ConversationItem';
import { MessageBubble } from '../components/MessageBubble';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS } from '../theme/typography';

interface ChatScreenProps {
  conversations: readonly DemoConversation[];
  activeConversationId: string | null;
  onOpenConversation: (conversationId: string) => void;
  onCloseConversation: () => void;
  onSendMessage: (conversationId: string, text: string) => void;
}

export const ChatScreen: React.FC<ChatScreenProps> = ({
  conversations,
  activeConversationId,
  onOpenConversation,
  onCloseConversation,
  onSendMessage,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'unread'>('all');
  const [draftMessage, setDraftMessage] = useState('');

  const filteredConversations = useMemo(
    () => filterConversations(conversations, searchQuery, filterTab),
    [conversations, filterTab, searchQuery],
  );

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [activeConversationId, conversations],
  );

  const handleSend = () => {
    if (!activeConversation || !draftMessage.trim()) return;
    onSendMessage(activeConversation.id, draftMessage);
    setDraftMessage('');
  };

  if (activeConversation) {
    return (
      <KeyboardAvoidingView
        style={styles.threadContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
      >
        {/* En-tête de discussion */}
        <View style={styles.threadHeader}>
          <Pressable
            onPress={onCloseConversation}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Retour aux messages"
          >
            <Ionicons name="arrow-back" size={20} color={SUNGA_COLORS.luminousWhite} />
          </Pressable>

          <View style={styles.threadAvatar}>
            <Text style={styles.threadAvatarText}>{activeConversation.initials}</Text>
          </View>

          <View style={styles.threadIdentity}>
            <Text numberOfLines={1} style={styles.threadName}>
              {activeConversation.participantName}
            </Text>
            <Text numberOfLines={1} style={styles.threadStatus}>
              {activeConversation.isOnline
                ? 'En ligne (démonstration locale)'
                : 'Messagerie de démonstration'}
            </Text>
          </View>
        </View>

        {/* Zone des messages */}
        <ScrollView
          contentContainerStyle={styles.messagesList}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.demoBanner}>
            <Text style={styles.demoBannerText}>
              Conversation locale en mémoire : les messages ne sont pas envoyés à de
              vrais utilisateurs.
            </Text>
          </View>

          {activeConversation.messages.map((msg) => (
            <MessageBubble key={msg.id} message={msg} />
          ))}
        </ScrollView>

        {/* Champ d'envoi */}
        <View style={styles.composerRow}>
          <TextInput
            value={draftMessage}
            onChangeText={setDraftMessage}
            placeholder="Écrire un message de démonstration..."
            placeholderTextColor={SUNGA_SURFACES.placeholder}
            selectionColor={SUNGA_COLORS.electricBlue}
            multiline
            style={styles.composerInput}
          />
          <Pressable
            onPress={handleSend}
            disabled={!draftMessage.trim()}
            style={[
              styles.sendBtn,
              !draftMessage.trim() && styles.sendBtnDisabled,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Envoyer le message"
          >
            <Ionicons name="send" size={18} color={SUNGA_COLORS.luminousWhite} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    );
  }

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

      {/* Recherche de conversations */}
      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={18} color={SUNGA_SURFACES.textMuted} />
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Rechercher une conversation..."
          placeholderTextColor={SUNGA_SURFACES.placeholder}
          selectionColor={SUNGA_COLORS.electricBlue}
          style={styles.searchInput}
        />
      </View>

      {/* Filtres Tous / Non lus */}
      <View style={styles.filterTabs}>
        <Pressable
          onPress={() => setFilterTab('all')}
          style={[styles.filterTab, filterTab === 'all' && styles.filterTabActive]}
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
    paddingTop: 14,
    paddingBottom: 24,
  },
  title: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 23,
    color: SUNGA_COLORS.luminousWhite,
  },
  subtitle: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    color: SUNGA_SURFACES.textSecondary,
    marginTop: 4,
    marginBottom: 14,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    borderRadius: 15,
    borderWidth: 1.2,
    borderColor: SUNGA_COLORS.slateBlue,
    backgroundColor: SUNGA_SURFACES.glassBackground,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    minHeight: 42,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 14.5,
    color: SUNGA_COLORS.luminousWhite,
  },
  filterTabs: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  filterTab: {
    minHeight: 38,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.slateBlue,
    backgroundColor: 'rgba(5, 9, 31, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterTabActive: {
    borderColor: SUNGA_COLORS.electricBlue,
    backgroundColor: SUNGA_COLORS.electricBlue,
  },
  filterTabText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 13,
    color: SUNGA_SURFACES.textSecondary,
  },
  filterTabTextActive: {
    color: SUNGA_COLORS.luminousWhite,
  },
  threadContainer: {
    flex: 1,
  },
  threadHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(52, 59, 92, 0.7)',
    backgroundColor: 'rgba(5, 9, 31, 0.9)',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  threadAvatar: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: SUNGA_COLORS.deepNeonBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  threadAvatarText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 14,
    color: SUNGA_COLORS.luminousWhite,
  },
  threadIdentity: {
    flex: 1,
  },
  threadName: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15.5,
    color: SUNGA_COLORS.luminousWhite,
  },
  threadStatus: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 12,
    color: SUNGA_COLORS.electricBlue,
  },
  messagesList: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  demoBanner: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: SUNGA_SURFACES.infoBorder,
    backgroundColor: SUNGA_SURFACES.infoSurface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 14,
  },
  demoBannerText: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 12,
    color: SUNGA_SURFACES.textSecondary,
    textAlign: 'center',
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(52, 59, 92, 0.7)',
    backgroundColor: 'rgba(5, 9, 31, 0.92)',
  },
  composerInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 110,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.slateBlue,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 14,
    color: SUNGA_COLORS.luminousWhite,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: SUNGA_COLORS.electricBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    backgroundColor: SUNGA_SURFACES.disabledButtonBg,
  },
});
