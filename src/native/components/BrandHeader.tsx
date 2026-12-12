import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { SUNGA_COLORS } from '../theme/colors';
import { SUNGA_TYPOGRAPHY } from '../theme/typography';

interface BrandHeaderProps {
  compact?: boolean;
  showTagline?: boolean;
}

export const BrandHeader: React.FC<BrandHeaderProps> = ({
  compact = false,
  showTagline = true,
}) => {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(reduceMotion ? 1 : 0);
  const translateY = useSharedValue(reduceMotion ? 0 : 10);

  useEffect(() => {
    if (reduceMotion) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }

    opacity.value = withDelay(
      100,
      withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) }),
    );
    translateY.value = withDelay(
      100,
      withTiming(0, { duration: 300, easing: Easing.out(Easing.cubic) }),
    );
  }, [opacity, reduceMotion, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View
      style={[styles.container, compact && styles.containerCompact, animatedStyle]}
      accessible
      accessibilityRole="header"
      accessibilityLabel="SUNGA. Trouvez la bonne personne pour vous aider."
    >
      <View style={styles.brandRow}>
        <View style={styles.emblemContainer} importantForAccessibility="no">
          <Svg width={32} height={32} viewBox="0 0 28 28">
            <Circle
              cx={14}
              cy={14}
              r={11.5}
              fill="none"
              stroke={SUNGA_COLORS.border}
              strokeWidth={1.8}
            />
            <Path
              d="M8.5 17.5C10.1 19.6 12.1 20.5 14 20.5C16.8 20.5 19.2 18.7 19.8 16.1"
              fill="none"
              stroke={SUNGA_COLORS.orangePrimary}
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <Path
              d="M19.5 10.5C17.9 8.4 15.9 7.5 14 7.5C11.2 7.5 8.8 9.3 8.2 11.9"
              fill="none"
              stroke={SUNGA_COLORS.black}
              strokeWidth={2.2}
              strokeLinecap="round"
            />
            <Circle cx={14} cy={14} r={2.6} fill={SUNGA_COLORS.orangePrimary} />
          </Svg>
        </View>

        <Text style={[SUNGA_TYPOGRAPHY.brandName, compact && styles.brandNameCompact]}>
          SUNGA
        </Text>
      </View>

      {showTagline ? (
        <Text style={[SUNGA_TYPOGRAPHY.brandTagline, styles.tagline]}>
          Trouvez la bonne personne pour vous aider.
        </Text>
      ) : null}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
    paddingHorizontal: 12,
  },
  containerCompact: {
    marginBottom: 16,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  emblemContainer: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandNameCompact: {
    fontSize: 28,
    lineHeight: 34,
  },
  tagline: {
    marginTop: 8,
    maxWidth: 320,
  },
});
