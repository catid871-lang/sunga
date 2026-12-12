import React, { useRef, useState } from 'react';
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
import { MessageBubble } from '../components/MessageBubble';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS } from '../theme/typography';

interface ChatConversationScreenProps {
  conversation: DemoConversation;
  onBack: () => void;
  onSendMessage: (conversationId: string, text: string) => void;
}

/**
 * Écran de conversation mobile en plein écran (React Native) :
 * - En-tête fixe horizontal avec retour, avatar, nom, statut en ligne, boutons d'appel et menu 3 points
 * - Zone de message défilante remplissant tout l'espace disponible
 * - Barre de saisie fixée en bas au-dessus du clavier Android avec touche d'envoi orange
 */
export const ChatConversationScreen: React.FC<ChatConversationScreenProps> = ({
  conversation,
  onBack,
  onSendMessage,
}) => {
  const [draftMessage, setDraftMessage] = useState('');
  const scrollViewRef = useRef<any>(null);

  const handleSend = () => {
    const trimmed = draftMessage.trim();
    if (!trimmed) return;
    onSendMessage(conversation.id, trimmed);
    setDraftMessage('');
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
    >
      {/* En-tête de conversation fixe */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Pressable
            onPress={onBack}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Retour à la liste des conversations"
          >
            <Ionicons name="arrow-back" size={22} color={SUNGA_COLORS.black} />
          </Pressable>

          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{conversation.initials}</Text>
          </View>

          <View style={styles.identityCol}>
            <Text style={styles.nameText} numberOfLines={1}>
              {conversation.participantName}
            </Text>
            <Text style={styles.statusText} numberOfLines={1}>
              {conversation.isOnline ? 'En ligne' : 'Vu récemment'}
            </Text>
          </View>
        </View>

        <View style={styles.headerRight}>
          <Pressable
            onPress={() => alert(`Appel audio (démo) avec ${conversation.participantName}`)}
            style={styles.actionIconBtn}
            accessibilityRole="button"
            accessibilityLabel="Appel audio"
          >
            <Ionicons name="call-outline" size={20} color={SUNGA_COLORS.black} />
          </Pressable>

          <Pressable
            onPress={() => alert(`Appel vidéo (démo) avec ${conversation.participantName}`)}
            style={styles.actionIconBtn}
            accessibilityRole="button"
            accessibilityLabel="Appel vidéo"
          >
            <Ionicons name="videocam-outline" size={20} color={SUNGA_COLORS.black} />
          </Pressable>

          <Pressable
            onPress={() => alert('Options de discussion (démo)')}
            style={styles.actionIconBtn}
            accessibilityRole="button"
            accessibilityLabel="Menu d'options"
          >
            <Ionicons name="ellipsis-vertical" size={20} color={SUNGA_COLORS.black} />
          </Pressable>
        </View>
      </View>

      {/* Zone des messages */}
      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={styles.messagesContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => {
          scrollViewRef.current?.scrollToEnd({ animated: true });
        }}
      >
        <View style={styles.demoBanner}>
          <Text style={styles.demoBannerText}>
            Conversation locale chiffrée de démonstration. Les messages s&apos;affichent immédiatement en mémoire.
          </Text>
        </View>

        {conversation.messages.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              Aucun message dans cet échange. Écrivez le premier message ci-dessous.
            </Text>
          </View>
        ) : (
          conversation.messages.map((msg) => (
            <MessageBubble key={msg.id} message={msg} />
          ))
        )}
      </ScrollView>

      {/* Barre de saisie fixée en bas */}
      <View style={styles.composerRow}>
        <Pressable
          onPress={() => alert('Pièce jointe (démo locale)')}
          style={styles.attachBtn}
          accessibilityRole="button"
          accessibilityLabel="Joindre un fichier"
        >
          <Ionicons name="attach" size={22} color={SUNGA_SURFACES.textSecondary} />
        </Pressable>

        <TextInput
          value={draftMessage}
          onChangeText={setDraftMessage}
          placeholder="Écrire un message..."
          placeholderTextColor={SUNGA_SURFACES.placeholder}
          selectionColor={SUNGA_COLORS.orangePrimary}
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
          accessibilityState={{ disabled: !draftMessage.trim() }}
        >
          <Ionicons
            name="send"
            size={18}
            color={draftMessage.trim() ? SUNGA_COLORS.white : SUNGA_SURFACES.disabledButtonText}
          />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: SUNGA_COLORS.white,
  },
  header: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.white,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: SUNGA_COLORS.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    color: SUNGA_COLORS.white,
  },
  identityCol: {
    flex: 1,
  },
  nameText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 16,
    color: SUNGA_COLORS.black,
  },
  statusText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 13,
    color: SUNGA_COLORS.orangePrimary,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messagesContent: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 12,
  },
  demoBanner: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,121,0,0.35)',
    backgroundColor: SUNGA_SURFACES.infoSurface,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 6,
  },
  demoBannerText: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 14,
    lineHeight: 20,
    color: SUNGA_COLORS.black,
    textAlign: 'center',
  },
  emptyBox: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 15,
    color: SUNGA_SURFACES.textSecondary,
    textAlign: 'center',
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.white,
  },
  attachBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: SUNGA_COLORS.lightGray,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 110,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.lightGray,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 15,
    color: SUNGA_COLORS.black,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: SUNGA_COLORS.orangePrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    backgroundColor: SUNGA_SURFACES.disabledButtonBg,
  },
});
