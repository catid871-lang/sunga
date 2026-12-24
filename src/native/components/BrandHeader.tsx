import React, { useEffect } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { SUNGA_ICON_192 } from '../../utils/sungaBrandAssets';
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
        <Image
          source={{ uri: SUNGA_ICON_192 }}
          resizeMode="cover"
          style={[styles.brandIcon, compact && styles.brandIconCompact]}
          importantForAccessibility="no"
        />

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
  brandIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
  },
  brandIconCompact: {
    width: 32,
    height: 32,
    borderRadius: 8,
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
