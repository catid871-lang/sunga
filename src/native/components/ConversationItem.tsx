import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DemoConversation } from '../../data/sungaMockData';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS } from '../theme/typography';

interface ConversationItemProps {
  conversation: DemoConversation;
  onPress: (conversation: DemoConversation) => void;
}

export const ConversationItem: React.FC<ConversationItemProps> = ({
  conversation,
  onPress,
}) => {
  const hasUnread = conversation.unreadCount > 0;

  return (
    <Pressable
      onPress={() => onPress(conversation)}
      style={[styles.row, hasUnread && styles.rowUnread]}
      android_ripple={{ color: 'rgba(255, 121, 0, 0.16)' }}
      accessibilityRole="button"
      accessibilityLabel={`Conversation avec ${conversation.participantName}`}
    >
      <View style={styles.avatarWrap}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{conversation.initials}</Text>
        </View>
        {conversation.isOnline ? <View style={styles.onlineDot} /> : null}
      </View>

      <View style={styles.body}>
        <View style={styles.topLine}>
          <Text style={styles.name}>{conversation.participantName}</Text>
          <Text style={styles.time}>{conversation.lastTime}</Text>
        </View>

        <Text style={styles.role}>{conversation.participantRole}</Text>

        <View style={styles.bottomLine}>
          <Text
            numberOfLines={2}
            style={[
              styles.preview,
              hasUnread && styles.previewUnread,
            ]}
          >
            {conversation.lastMessage}
          </Text>
          {hasUnread ? (
            <View style={styles.unreadBadge}>
              <Text style={styles.unreadText}>{conversation.unreadCount}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 72,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.cardBg,
    marginBottom: 12,
  },
  rowUnread: {
    borderColor: SUNGA_COLORS.orangePrimary,
  },
  avatarWrap: {
    position: 'relative',
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: SUNGA_COLORS.black,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
  },
  avatarText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 18,
    color: SUNGA_COLORS.white,
  },
  onlineDot: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: SUNGA_COLORS.orangePrimary,
    borderWidth: 2,
    borderColor: SUNGA_COLORS.white,
  },
  body: {
    flex: 1,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  name: {
    flex: 1,
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 18,
    lineHeight: 24,
    color: SUNGA_COLORS.black,
  },
  time: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 14,
    color: SUNGA_SURFACES.textMuted,
  },
  role: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    color: SUNGA_COLORS.orangePrimary,
    marginTop: 2,
  },
  bottomLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 6,
  },
  preview: {
    flex: 1,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 15,
    lineHeight: 21,
    color: SUNGA_SURFACES.textSecondary,
  },
  previewUnread: {
    fontFamily: SUNGA_FONTS.medium,
    color: SUNGA_COLORS.black,
  },
  unreadBadge: {
    minWidth: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: SUNGA_COLORS.orangePrimary,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 7,
  },
  unreadText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 13,
    color: SUNGA_COLORS.white,
  },
});
