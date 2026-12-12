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
 * - Fond orange principal #FF7900, texte blanc pur #FFFFFF
 * - Bordure orange lumineux #FF922E pour délimiter nettement la zone cliquable
 * - État désactivé bien lisible (#F2F2F2 + bordure #D9D9D9 + texte #737373)
 */
export const PrimaryButton: React.FC<PrimaryButtonProps> = ({
  title,
  onPress,
  disabled = false,
  loading = false,
  entranceDelayMs = 220,
}) => {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const entranceOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const entranceTranslateY = useSharedValue(reduceMotion ? 0 : 10);

  useEffect(() => {
    if (reduceMotion) {
      entranceOpacity.value = 1;
      entranceTranslateY.value = 0;
      return;
    }

    entranceOpacity.value = withDelay(
      entranceDelayMs,
      withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) }),
    );
    entranceTranslateY.value = withDelay(
      entranceDelayMs,
      withTiming(0, { duration: 280, easing: Easing.out(Easing.cubic) }),
    );
  }, [entranceDelayMs, entranceOpacity, entranceTranslateY, reduceMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: entranceOpacity.value,
    transform: [{ translateY: entranceTranslateY.value }, { scale: scale.value }],
  }));

  const isInactive = disabled || loading;

  const handlePressIn = () => {
    if (isInactive || reduceMotion) return;
    scale.value = withSpring(0.98, { damping: 18, stiffness: 320 });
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
          isInactive ? undefined : { color: 'rgba(255, 255, 255, 0.24)', borderless: false }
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
          <ActivityIndicator size="small" color={SUNGA_COLORS.white} />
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
    minHeight: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  buttonActive: {
    backgroundColor: SUNGA_COLORS.orangePrimary,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.orangePrimary,
    elevation: 4,
  },
  buttonDisabled: {
    backgroundColor: SUNGA_SURFACES.disabledButtonBg,
    borderWidth: 1.5,
    borderColor: SUNGA_SURFACES.disabledButtonBorder,
  },
  textDisabled: {
    color: SUNGA_SURFACES.disabledButtonText,
  },
});
