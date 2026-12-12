import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { ChatMessage } from '../../data/sungaMockData';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS } from '../theme/typography';

interface MessageBubbleProps {
  message: ChatMessage;
}

/**
 * Bulle de message haute lisibilité SUNGA :
 * - Envoyée en orange principal (#FF7900) avec texte blanc (#FFFFFF)
 * - Reçue en gris clair (#F2F2F2) avec texte noir (#000000) et bordure #D9D9D9
 */
export const MessageBubble: React.FC<MessageBubbleProps> = ({ message }) => {
  const reduceMotion = useReducedMotion();
  const isMine = message.sender === 'me';
  const opacity = useSharedValue(reduceMotion ? 1 : 0);
  const translateY = useSharedValue(reduceMotion ? 0 : 8);

  useEffect(() => {
    if (reduceMotion) return;
    opacity.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) });
    translateY.value = withTiming(0, { duration: 220, easing: Easing.out(Easing.cubic) });
  }, [opacity, reduceMotion, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View
      style={[
        styles.wrapper,
        isMine ? styles.wrapperMine : styles.wrapperTheirs,
        animStyle,
      ]}
    >
      <View
        style={[
          styles.bubble,
          isMine ? styles.bubbleMine : styles.bubbleTheirs,
        ]}
      >
        <Text style={[styles.text, isMine && styles.textMine]}>{message.text}</Text>
        <Text style={[styles.time, isMine && styles.timeMine]}>
          {message.timestamp}
        </Text>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 12,
    flexDirection: 'row',
  },
  wrapperMine: {
    justifyContent: 'flex-end',
  },
  wrapperTheirs: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '84%',
    borderRadius: 18,
    paddingHorizontal: 15,
    paddingVertical: 12,
  },
  bubbleMine: {
    backgroundColor: SUNGA_COLORS.orangePrimary,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.orangePrimary,
  },
  bubbleTheirs: {
    backgroundColor: SUNGA_SURFACES.receivedBubbleBg,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
  },
  text: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 16,
    lineHeight: 23,
    color: SUNGA_COLORS.black,
  },
  textMine: {
    color: SUNGA_COLORS.white,
  },
  time: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 13,
    color: SUNGA_SURFACES.textSecondary,
    marginTop: 5,
    textAlign: 'right',
  },
  timeMine: {
    color: SUNGA_COLORS.white,
  },
});
