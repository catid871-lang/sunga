import React, { useEffect, useRef, useState } from 'react';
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
import {
  createClientRequestId,
  getSuspensionRemainingMs,
  SungaGuardBlockInfo,
  SungaGuardSendOutcome,
  SungaGuardSuspensionInfo,
} from '../../chat/sungaGuard';
import {
  getGuardCopy,
  getGuardNetworkErrorMessage,
  getGuardNoticeLines,
  getGuardSuspendedLines,
} from '../../chat/sungaGuardCopy';
import { useSungaI18n } from '../../i18n';
import { MessageBubble } from '../components/MessageBubble';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS } from '../theme/typography';

interface ChatConversationScreenProps {
  conversation: DemoConversation;
  activeSuspension?: SungaGuardSuspensionInfo | null;
  onSuspensionExpired?: () => void;
  onBack: () => void;
  onSendMessage: (
    conversationId: string,
    text: string,
    clientRequestId?: string,
  ) => Promise<SungaGuardSendOutcome | void> | SungaGuardSendOutcome | void;
}

/**
 * Écran de conversation mobile en plein écran (React Native) :
 * - En-tête fixe horizontal avec retour, avatar, nom, statut en ligne, boutons d'appel et menu 3 points
 * - Zone de message défilante remplissant tout l'espace disponible
 * - Avis de sécurité discrets (orange & blanc), conservation du brouillon, pause temporaire réelle
 * - Barre de saisie fixée en bas au-dessus du clavier Android avec touche d'envoi orange
 */
export const ChatConversationScreen: React.FC<ChatConversationScreenProps> = ({
  conversation,
  activeSuspension = null,
  onSuspensionExpired,
  onBack,
  onSendMessage,
}) => {
  const { language } = useSungaI18n();
  const guardCopy = getGuardCopy(language);
  const [draftMessage, setDraftMessage] = useState('');
  const [guardWarning, setGuardWarning] = useState<SungaGuardBlockInfo | null>(null);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const scrollViewRef = useRef<any>(null);
  const isSendingRef = useRef(false);
  const pendingAttemptRef = useRef<{ signature: string; requestId: string } | null>(null);
  const expiryNotifiedForRef = useRef<string | null>(null);

  useEffect(() => {
    setGuardWarning(null);
    setNetworkError(null);
    pendingAttemptRef.current = null;
  }, [conversation.id]);

  const suspensionRemainingMs = getSuspensionRemainingMs(
    activeSuspension?.suspendedUntil,
    nowMs,
  );
  const isSuspendedNow = Boolean(activeSuspension) && suspensionRemainingMs > 0;

  useEffect(() => {
    if (!activeSuspension?.suspendedUntil) {
      expiryNotifiedForRef.current = null;
      return;
    }
    const targetUntil = activeSuspension.suspendedUntil;
    const tick = () => {
      const currentNow = Date.now();
      setNowMs(currentNow);
      if (getSuspensionRemainingMs(targetUntil, currentNow) <= 0) {
        if (expiryNotifiedForRef.current !== targetUntil) {
          expiryNotifiedForRef.current = targetUntil;
          onSuspensionExpired?.();
        }
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [activeSuspension?.suspendedUntil, onSuspensionExpired]);

  const handleSend = async () => {
    if (isSendingRef.current || isSuspendedNow) return;
    const trimmed = draftMessage.trim();
    if (!trimmed) return;

    const signature = `${conversation.id}::${trimmed}`;
    if (!pendingAttemptRef.current || pendingAttemptRef.current.signature !== signature) {
      pendingAttemptRef.current = {
        signature,
        requestId: createClientRequestId(),
      };
    }
    const clientRequestId = pendingAttemptRef.current.requestId;

    isSendingRef.current = true;
    setIsSending(true);
    setNetworkError(null);

    try {
      const outcome = await onSendMessage(conversation.id, trimmed, clientRequestId);
      if (!outcome || outcome.status === 'sent') {
        setDraftMessage('');
        setGuardWarning(null);
        setNetworkError(null);
        pendingAttemptRef.current = null;
        return;
      }
      if (outcome.status === 'blocked_by_guard') {
        pendingAttemptRef.current = null;
        setGuardWarning({
          status: 'blocked_by_guard',
          ruleCodes: outcome.ruleCodes,
          violations30d: outcome.violations30d,
          message: outcome.message,
        });
        setNetworkError(null);
        return;
      }
      if (outcome.status === 'messaging_suspended') {
        pendingAttemptRef.current = null;
        setGuardWarning(null);
        setNetworkError(null);
        return;
      }
      setNetworkError(getGuardNetworkErrorMessage(language));
    } catch {
      setNetworkError(getGuardNetworkErrorMessage(language));
    } finally {
      isSendingRef.current = false;
      setIsSending(false);
    }
  };

  const guardNoticeLines = guardWarning
    ? getGuardNoticeLines(language, guardWarning.violations30d)
    : null;
  const suspendedLines =
    isSuspendedNow && activeSuspension
      ? getGuardSuspendedLines(activeSuspension.suspendedUntil, language, nowMs)
      : null;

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

      {/* Avis discrets de sécurité / connexion */}
      {suspendedLines ? (
        <View style={styles.guardCard} accessibilityRole="alert">
          <Ionicons
            name="time-outline"
            size={18}
            color={SUNGA_COLORS.orangePrimary}
            style={styles.guardIcon}
          />
          <View style={styles.guardTextCol}>
            <Text style={styles.guardPrimaryText}>{suspendedLines[0]}</Text>
            <Text style={styles.guardSecondaryText}>{suspendedLines[1]}</Text>
          </View>
        </View>
      ) : null}

      {!isSuspendedNow && guardNoticeLines ? (
        <View style={styles.guardCard} accessibilityRole="alert">
          <Ionicons
            name="shield-outline"
            size={18}
            color={SUNGA_COLORS.orangePrimary}
            style={styles.guardIcon}
          />
          <View style={styles.guardTextCol}>
            {guardNoticeLines.map((line, index) => (
              <Text
                key={index}
                style={index === 0 ? styles.guardPrimaryText : styles.guardSecondaryText}
              >
                {line}
              </Text>
            ))}
          </View>
          <Pressable
            onPress={() => setGuardWarning(null)}
            style={styles.guardCloseBtn}
            accessibilityRole="button"
            accessibilityLabel={guardCopy.closeNoticeLabel}
          >
            <Ionicons name="close" size={16} color={SUNGA_SURFACES.textSecondary} />
          </Pressable>
        </View>
      ) : null}

      {!isSuspendedNow && networkError ? (
        <View style={styles.networkCard} accessibilityRole="alert">
          <Ionicons
            name="cloud-offline-outline"
            size={18}
            color={SUNGA_SURFACES.textSecondary}
            style={styles.guardIcon}
          />
          <Text style={styles.networkText}>{networkError}</Text>
          <Pressable
            onPress={() => setNetworkError(null)}
            style={styles.guardCloseBtn}
            accessibilityRole="button"
            accessibilityLabel={guardCopy.closeNoticeLabel}
          >
            <Ionicons name="close" size={16} color={SUNGA_SURFACES.textSecondary} />
          </Pressable>
        </View>
      ) : null}

      {/* Barre de saisie fixée en bas */}
      <View style={styles.composerRow}>
        <Pressable
          onPress={() =>
            alert(
              'L’envoi de fichiers, photos et vidéos est temporairement indisponible pendant la mise en place de la vérification de sécurité.',
            )
          }
          style={styles.attachBtn}
          accessibilityRole="button"
          accessibilityLabel="Envoi de fichiers temporairement indisponible"
          accessibilityState={{ disabled: true }}
        >
          <Ionicons name="attach" size={22} color={SUNGA_SURFACES.placeholder} />
        </Pressable>

        <TextInput
          value={draftMessage}
          editable={!isSuspendedNow && !isSending}
          onChangeText={(text) => {
            setDraftMessage(text);
            if (guardWarning) setGuardWarning(null);
          }}
          placeholder={
            isSuspendedNow
              ? guardCopy.composerSuspendedPlaceholder
              : 'Écrire un message...'
          }
          placeholderTextColor={SUNGA_SURFACES.placeholder}
          selectionColor={SUNGA_COLORS.orangePrimary}
          multiline
          style={[
            styles.composerInput,
            isSuspendedNow && styles.composerInputDisabled,
          ]}
        />

        <Pressable
          onPress={() => void handleSend()}
          disabled={isSuspendedNow || isSending || !draftMessage.trim()}
          style={[
            styles.sendBtn,
            (isSuspendedNow || isSending || !draftMessage.trim()) &&
              styles.sendBtnDisabled,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Envoyer le message"
          accessibilityState={{
            disabled: isSuspendedNow || isSending || !draftMessage.trim(),
          }}
        >
          <Ionicons
            name="send"
            size={18}
            color={
              !isSuspendedNow && !isSending && draftMessage.trim()
                ? SUNGA_COLORS.white
                : SUNGA_SURFACES.disabledButtonText
            }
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
  composerInputDisabled: {
    opacity: 0.6,
  },
  guardCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginHorizontal: 14,
    marginTop: 8,
    marginBottom: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,122,0,0.30)',
    backgroundColor: '#FFF8F2',
  },
  networkCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginHorizontal: 14,
    marginTop: 8,
    marginBottom: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.lightGray,
  },
  guardIcon: {
    marginTop: 2,
  },
  guardTextCol: {
    flex: 1,
    gap: 3,
  },
  guardPrimaryText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 13,
    lineHeight: 19,
    color: SUNGA_COLORS.black,
  },
  guardSecondaryText: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    lineHeight: 19,
    color: SUNGA_SURFACES.textSecondary,
  },
  networkText: {
    flex: 1,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    lineHeight: 19,
    color: SUNGA_SURFACES.textSecondary,
  },
  guardCloseBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
