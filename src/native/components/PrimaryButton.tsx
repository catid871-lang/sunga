import React, { useEffect } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_TYPOGRAPHY } from '../theme/typography';

interface PrimaryButtonProps {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  entranceDelayMs?: number;
}

/**
 * Bouton principal SUNGA :
 * - Bleu électrique #087FF5, texte blanc #F5F7FF
 * - Légère réduction à l'appui avec ressort natif
 * - État désactivé clair et indicateur de chargement animé
 */
export const PrimaryButton: React.FC<PrimaryButtonProps> = ({
  title,
  onPress,
  disabled = false,
  loading = false,
  entranceDelayMs = 460,
}) => {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const entranceOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const entranceTranslateY = useSharedValue(reduceMotion ? 0 : 12);

  useEffect(() => {
    if (reduceMotion) {
      entranceOpacity.value = 1;
      entranceTranslateY.value = 0;
      return;
    }

    entranceOpacity.value = withDelay(
      entranceDelayMs,
      withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }),
    );
    entranceTranslateY.value = withDelay(
      entranceDelayMs,
      withTiming(0, { duration: 420, easing: Easing.out(Easing.cubic) }),
    );
  }, [entranceDelayMs, entranceOpacity, entranceTranslateY, reduceMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: entranceOpacity.value,
    transform: [{ translateY: entranceTranslateY.value }, { scale: scale.value }],
  }));

  const isInactive = disabled || loading;

  const handlePressIn = () => {
    if (isInactive || reduceMotion) return;
    scale.value = withSpring(0.97, { damping: 18, stiffness: 320 });
  };

  const handlePressOut = () => {
    if (reduceMotion) return;
    scale.value = withSpring(1, { damping: 16, stiffness: 280 });
  };

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={isInactive}
        android_ripple={
          isInactive ? undefined : { color: 'rgba(245, 247, 255, 0.22)', borderless: false }
        }
        style={[
          styles.button,
          disabled && !loading ? styles.buttonDisabled : styles.buttonActive,
        ]}
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ disabled: isInactive, busy: loading }}
      >
        {loading ? (
          <ActivityIndicator size="small" color={SUNGA_COLORS.luminousWhite} />
        ) : (
          <Text
            style={[
              SUNGA_TYPOGRAPHY.button,
              disabled && styles.textDisabled,
            ]}
          >
            {title}
          </Text>
        )}
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  buttonActive: {
    backgroundColor: SUNGA_COLORS.electricBlue,
    shadowColor: SUNGA_COLORS.electricBlue,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.36,
    shadowRadius: 16,
    elevation: 6,
  },
  buttonDisabled: {
    backgroundColor: SUNGA_SURFACES.disabledButtonBg,
    borderWidth: 1,
    borderColor: 'rgba(52, 59, 92, 0.7)',
  },
  textDisabled: {
    color: SUNGA_SURFACES.disabledButtonText,
  },
});
