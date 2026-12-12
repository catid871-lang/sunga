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
 * Bulle de message :
 * - Envoyée en bleu électrique (#087FF5)
 * - Reçue en bleu-gris (#343B5C)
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
        <Text style={styles.text}>{message.text}</Text>
        <Text style={[styles.time, isMine && styles.timeMine]}>
          {message.timestamp}
        </Text>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 10,
    flexDirection: 'row',
  },
  wrapperMine: {
    justifyContent: 'flex-end',
  },
  wrapperTheirs: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '82%',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bubbleMine: {
    backgroundColor: SUNGA_COLORS.electricBlue,
    borderBottomWidth: 0,
  },
  bubbleTheirs: {
    backgroundColor: SUNGA_COLORS.slateBlue,
    borderWidth: 1,
    borderColor: 'rgba(245, 247, 255, 0.12)',
  },
  text: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 14,
    lineHeight: 20,
    color: SUNGA_COLORS.luminousWhite,
  },
  time: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 10.5,
    color: SUNGA_SURFACES.textSecondary,
    marginTop: 4,
    textAlign: 'right',
  },
  timeMine: {
    color: 'rgba(245, 247, 255, 0.82)',
  },
});
