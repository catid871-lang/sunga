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
  return (
    <Pressable
      onPress={() => onPress(conversation)}
      style={styles.row}
      android_ripple={{ color: 'rgba(8, 127, 245, 0.14)' }}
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
          <Text numberOfLines={1} style={styles.name}>
            {conversation.participantName}
          </Text>
          <Text style={styles.time}>{conversation.lastTime}</Text>
        </View>

        <Text numberOfLines={1} style={styles.role}>
          {conversation.participantRole}
        </Text>

        <View style={styles.bottomLine}>
          <Text
            numberOfLines={1}
            style={[
              styles.preview,
              conversation.unreadCount > 0 && styles.previewUnread,
            ]}
          >
            {conversation.lastMessage}
          </Text>
          {conversation.unreadCount > 0 ? (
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
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(52, 59, 92, 0.72)',
    backgroundColor: SUNGA_SURFACES.glassBackground,
    marginBottom: 10,
  },
  avatarWrap: {
    position: 'relative',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: SUNGA_COLORS.deepNeonBlue,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(8, 127, 245, 0.4)',
  },
  avatarText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 16,
    color: SUNGA_COLORS.luminousWhite,
  },
  onlineDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: SUNGA_COLORS.electricBlue,
    borderWidth: 2,
    borderColor: SUNGA_COLORS.midnightBlue,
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
    fontSize: 15,
    color: SUNGA_COLORS.luminousWhite,
  },
  time: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 11.5,
    color: SUNGA_SURFACES.textMuted,
  },
  role: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 12,
    color: SUNGA_COLORS.electricBlue,
    marginTop: 1,
  },
  bottomLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 4,
  },
  preview: {
    flex: 1,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    color: SUNGA_SURFACES.textSecondary,
  },
  previewUnread: {
    fontFamily: SUNGA_FONTS.medium,
    color: SUNGA_COLORS.luminousWhite,
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: SUNGA_COLORS.electricBlue,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 11,
    color: SUNGA_COLORS.luminousWhite,
  },
});
