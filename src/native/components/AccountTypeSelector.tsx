import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { AccountType } from '../../utils/authValidation';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS, SUNGA_TYPOGRAPHY } from '../theme/typography';

interface AccountTypeSelectorProps {
  value: AccountType | null;
  onChange: (next: AccountType) => void;
  error?: string;
  compact?: boolean;
  entranceDelayMs?: number;
}

interface RoleOptionConfig {
  id: AccountType;
  title: string;
  description: string;
  iconName: string;
}

const ROLE_OPTIONS: readonly RoleOptionConfig[] = [
  {
    id: 'client',
    title: 'Client',
    description:
      'Je recherche des professionnels pour réaliser mes travaux et mes services.',
    iconName: 'person-outline',
  },
  {
    id: 'provider',
    title: 'Prestataire',
    description:
      'Je propose mes compétences et je souhaite trouver de nouveaux clients.',
    iconName: 'construct-outline',
  },
] as const;

interface RoleCardProps {
  option: RoleOptionConfig;
  selected: boolean;
  onSelect: () => void;
  compact: boolean;
}

const RoleCard: React.FC<RoleCardProps> = ({ option, selected, onSelect, compact }) => {
  const reduceMotion = useReducedMotion();
  const activeProgress = useSharedValue(selected ? 1 : 0);
  const pressScale = useSharedValue(1);

  useEffect(() => {
    activeProgress.value = withTiming(selected ? 1 : 0, {
      duration: reduceMotion ? 0 : 180,
      easing: Easing.out(Easing.cubic),
    });
  }, [activeProgress, reduceMotion, selected]);

  const animatedCardStyle = useAnimatedStyle(() => {
    const borderColor = interpolateColor(
      activeProgress.value,
      [0, 1],
      [SUNGA_COLORS.border, SUNGA_COLORS.orangePrimary],
    );
    const backgroundColor = interpolateColor(
      activeProgress.value,
      [0, 1],
      [SUNGA_COLORS.lightGray, SUNGA_SURFACES.cardSelectedBackground],
    );

    return {
      borderColor,
      backgroundColor,
      transform: [{ scale: pressScale.value }],
    };
  });

  return (
    <Animated.View style={[styles.cardWrapper, animatedCardStyle]}>
      <Pressable
        onPress={onPressHandler(onSelect)}
        onPressIn={() => {
          if (!reduceMotion) {
            pressScale.value = withSpring(0.98, { damping: 18, stiffness: 320 });
          }
        }}
        onPressOut={() => {
          if (!reduceMotion) {
            pressScale.value = withSpring(1, { damping: 16, stiffness: 280 });
          }
        }}
        style={[styles.cardPressable, compact && styles.cardPressableCompact]}
        android_ripple={{ color: 'rgba(255, 121, 0, 0.2)' }}
        accessibilityRole="radio"
        accessibilityLabel={`${option.title}. ${option.description}`}
        accessibilityState={{ selected }}
      >
        <View style={styles.cardTopRow}>
          <View
            style={[
              styles.iconContainer,
              selected && styles.iconContainerSelected,
            ]}
          >
            <Ionicons
              name={option.iconName}
              size={22}
              color={selected ? SUNGA_COLORS.white : SUNGA_COLORS.black}
            />
          </View>

          <View style={styles.stateRightRow}>
            {selected ? (
              <View style={styles.selectedIndicator}>
                <Ionicons name="checkmark-circle" size={20} color={SUNGA_COLORS.orangePrimary} />
                <Text style={styles.selectedLabel}>Sélectionné</Text>
              </View>
            ) : (
              <View style={styles.radioDot} />
            )}
          </View>
        </View>

        <Text style={styles.cardTitle}>{option.title}</Text>
        <Text style={styles.cardDescription}>{option.description}</Text>
      </Pressable>
    </Animated.View>
  );
};

function onPressHandler(fn: () => void) {
  return () => fn();
}

export const AccountTypeSelector: React.FC<AccountTypeSelectorProps> = ({
  value,
  onChange,
  error,
  compact = false,
  entranceDelayMs = 160,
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
      entranceDelayMs,
      withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) }),
    );
    translateY.value = withDelay(
      entranceDelayMs,
      withTiming(0, { duration: 300, easing: Easing.out(Easing.cubic) }),
    );
  }, [entranceDelayMs, opacity, reduceMotion, translateY]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View style={[styles.container, containerStyle]}>
      <Text style={[SUNGA_TYPOGRAPHY.label, styles.sectionTitle]}>
        Quel type de compte souhaitez-vous créer ?
      </Text>

      <View style={styles.cardsColumn}>
        {ROLE_OPTIONS.map((option) => (
          <RoleCard
            key={option.id}
            option={option}
            selected={value === option.id}
            onSelect={() => onChange(option.id)}
            compact={compact}
          />
        ))}
      </View>

      {error ? (
        <View style={styles.errorRow} accessibilityLiveRegion="polite" accessibilityRole="alert">
          <Ionicons name="alert-circle-outline" size={16} color={SUNGA_SURFACES.errorText} />
          <Text style={[SUNGA_TYPOGRAPHY.errorText, styles.errorText]}>{error}</Text>
        </View>
      ) : null}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 20,
  },
  sectionTitle: {
    marginBottom: 12,
    marginLeft: 2,
  },
  cardsColumn: {
    gap: 12,
  },
  cardWrapper: {
    borderRadius: 18,
    borderWidth: 1.8,
    overflow: 'hidden',
  },
  cardPressable: {
    paddingHorizontal: 16,
    paddingVertical: 15,
    minHeight: 96,
  },
  cardPressableCompact: {
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  iconContainer: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: SUNGA_COLORS.white,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconContainerSelected: {
    backgroundColor: SUNGA_COLORS.orangePrimary,
    borderColor: SUNGA_COLORS.orangePrimary,
  },
  stateRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  selectedIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  selectedLabel: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 13,
    color: SUNGA_COLORS.orangePrimary,
  },
  radioDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: SUNGA_COLORS.mediumGray,
    backgroundColor: SUNGA_COLORS.white,
  },
  cardTitle: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 18,
    lineHeight: 24,
    color: SUNGA_COLORS.black,
    marginBottom: 4,
  },
  cardDescription: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 15,
    lineHeight: 21,
    color: SUNGA_SURFACES.textSecondary,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    marginLeft: 2,
  },
  errorText: {
    flex: 1,
  },
});
