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
 * Carte Glassmorphism optimisée pour Android d'entrée/milieu de gamme :
 * - Fond translucide bleu nuit sans flou temps réel coûteux
 * - Bordure fine bleu-gris avec reflet lumineux supérieur discret
 * - Ombre bleue maîtrisée
 */
export const GlassCard: React.FC<GlassCardProps> = ({ children, compact = false, style }) => {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(reduceMotion ? 1 : 0);
  const translateY = useSharedValue(reduceMotion ? 0 : 18);

  useEffect(() => {
    if (reduceMotion) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }

    opacity.value = withDelay(
      280,
      withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) }),
    );
    translateY.value = withDelay(
      280,
      withTiming(0, { duration: 520, easing: Easing.out(Easing.cubic) }),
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
      {/* Reflet supérieur discret pour accentuer l'effet verre sans surcharge GPU */}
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
    backgroundColor: SUNGA_SURFACES.glassBackground,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: SUNGA_SURFACES.glassHighlightBorder,
    paddingHorizontal: 22,
    paddingVertical: 26,
    overflow: 'hidden',
    shadowColor: SUNGA_COLORS.electricBlue,
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.16,
    shadowRadius: 28,
    elevation: 10,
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
    height: 1,
    backgroundColor: SUNGA_SURFACES.glassBlueEdge,
  },
});
