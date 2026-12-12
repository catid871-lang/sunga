import React, { useEffect } from 'react';
import { StyleSheet, View, ViewStyle, StyleProp } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';

interface GlassCardProps {
  children: React.ReactNode;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Carte SUNGA optimisée pour la lisibilité et Android d'entrée de gamme :
 * - Fond blanc #FFFFFF (se détache nettement sur le motif SUNGA)
 * - Bordure visible #D9D9D9 + reflet supérieur #FF7900 discret
 * - Sans flou coûteux ni ombre lourde
 */
export const GlassCard: React.FC<GlassCardProps> = ({ children, compact = false, style }) => {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(reduceMotion ? 1 : 0);
  const translateY = useSharedValue(reduceMotion ? 0 : 12);

  useEffect(() => {
    if (reduceMotion) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }

    opacity.value = withDelay(
      140,
      withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) }),
    );
    translateY.value = withDelay(
      140,
      withTiming(0, { duration: 320, easing: Easing.out(Easing.cubic) }),
    );
  }, [opacity, reduceMotion, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View
      style={[
        styles.card,
        compact && styles.cardCompact,
        animatedStyle,
        style,
      ]}
    >
      <View style={styles.topLuminanceEdge} pointerEvents="none" />
      {children}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    backgroundColor: SUNGA_COLORS.cardBg,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    paddingHorizontal: 22,
    paddingVertical: 26,
    overflow: 'hidden',
    shadowColor: SUNGA_COLORS.black,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  cardCompact: {
    paddingHorizontal: 18,
    paddingVertical: 20,
    borderRadius: 20,
  },
  topLuminanceEdge: {
    position: 'absolute',
    top: 0,
    left: 24,
    right: 24,
    height: 2,
    backgroundColor: SUNGA_SURFACES.cardEdgeHighlight,
  },
});
