import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { ServiceCategory } from '../../data/sungaMockData';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS } from '../theme/typography';

interface ServiceCategoryCardProps {
  category: ServiceCategory;
  selected?: boolean;
  onPress: () => void;
  compact?: boolean;
}

export const ServiceCategoryCard: React.FC<ServiceCategoryCardProps> = ({
  category,
  selected = false,
  onPress,
  compact = false,
}) => {
  const reduceMotion = useReducedMotion();
  const activeProgress = useSharedValue(selected ? 1 : 0);
  const pressScale = useSharedValue(1);

  useEffect(() => {
    activeProgress.value = withTiming(selected ? 1 : 0, {
      duration: reduceMotion ? 0 : 180,
      easing: Easing.out(Easing.cubic),
    });
  }, [activeProgress, reduceMotion, selected]);

  const cardStyle = useAnimatedStyle(() => ({
    borderColor: interpolateColor(
      activeProgress.value,
      [0, 1],
      [SUNGA_COLORS.slateBlue, SUNGA_COLORS.electricBlue],
    ),
    backgroundColor: interpolateColor(
      activeProgress.value,
      [0, 1],
      ['rgba(5, 9, 31, 0.74)', 'rgba(8, 127, 245, 0.16)'],
    ),
    transform: [{ scale: pressScale.value }],
  }));

  return (
    <Animated.View style={[styles.wrapper, compact && styles.wrapperCompact, cardStyle]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => {
          if (!reduceMotion) {
            pressScale.value = withSpring(0.96, { damping: 18, stiffness: 320 });
          }
        }}
        onPressOut={() => {
          if (!reduceMotion) {
            pressScale.value = withSpring(1, { damping: 16, stiffness: 280 });
          }
        }}
        style={styles.pressable}
        accessibilityRole="button"
        accessibilityLabel={category.label}
        accessibilityState={{ selected }}
      >
        <View style={[styles.iconBox, selected && styles.iconBoxSelected]}>
          <Ionicons
            name={category.iconName}
            size={20}
            color={selected ? SUNGA_COLORS.electricBlue : SUNGA_COLORS.luminousWhite}
          />
        </View>
        <Text numberOfLines={2} style={styles.label}>
          {category.shortLabel}
        </Text>
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    width: '48%',
    borderRadius: 16,
    borderWidth: 1.2,
    overflow: 'hidden',
  },
  wrapperCompact: {
    width: '48%',
  },
  pressable: {
    minHeight: 74,
    paddingHorizontal: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: 'rgba(52, 59, 92, 0.42)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxSelected: {
    backgroundColor: 'rgba(8, 127, 245, 0.22)',
  },
  label: {
    flex: 1,
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 13,
    lineHeight: 17,
    color: SUNGA_COLORS.luminousWhite,
  },
});
