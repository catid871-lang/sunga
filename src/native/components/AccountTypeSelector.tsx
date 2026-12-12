import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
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
  const pulseScale = useSharedValue(1);

  useEffect(() => {
    activeProgress.value = withTiming(selected ? 1 : 0, {
      duration: reduceMotion ? 0 : 220,
      easing: Easing.out(Easing.cubic),
    });

    if (selected && !reduceMotion) {
      pulseScale.value = withSequence(
        withSpring(0.97, { damping: 18, stiffness: 360 }),
        withSpring(1, { damping: 14, stiffness: 260 }),
      );
    }
  }, [activeProgress, pulseScale, reduceMotion, selected]);

  const animatedCardStyle = useAnimatedStyle(() => {
    const borderColor = interpolateColor(
      activeProgress.value,
      [0, 1],
      [SUNGA_COLORS.slateBlue, SUNGA_COLORS.electricBlue],
    );
    const backgroundColor = interpolateColor(
      activeProgress.value,
      [0, 1],
      ['rgba(5, 9, 31, 0.72)', 'rgba(8, 127, 245, 0.14)'],
    );

    return {
      borderColor,
      backgroundColor,
      transform: [{ scale: pulseScale.value }],
    };
  });

  return (
    <Animated.View
      style={[
        styles.cardWrapper,
        selected && styles.cardWrapperSelected,
        animatedCardStyle,
      ]}
    >
      <Pressable
        onPress={onSelect}
        style={[styles.cardPressable, compact && styles.cardPressableCompact]}
        android_ripple={{ color: 'rgba(8, 127, 245, 0.2)' }}
        accessibilityRole="button"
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
              size={20}
              color={selected ? SUNGA_COLORS.electricBlue : SUNGA_SURFACES.textSecondary}
            />
          </View>

          <View style={[styles.radioDot, selected && styles.radioDotSelected]}>
            {selected ? <View style={styles.radioDotInner} /> : null}
          </View>
        </View>

        <Text style={[styles.cardTitle, selected && styles.cardTitleSelected]}>
          {option.title}
        </Text>
        <Text style={styles.cardDescription}>{option.description}</Text>
      </Pressable>
    </Animated.View>
  );
};

/**
 * Sélecteur de type de compte SUNGA (Client ou Prestataire).
 * Aucune option sélectionnée par défaut, sélection unique, animation native fluide.
 */
export const AccountTypeSelector: React.FC<AccountTypeSelectorProps> = ({
  value,
  onChange,
  error,
  compact = false,
  entranceDelayMs = 310,
}) => {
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
      entranceDelayMs,
      withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }),
    );
    translateY.value = withDelay(
      entranceDelayMs,
      withTiming(0, { duration: 420, easing: Easing.out(Easing.cubic) }),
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
          <Ionicons name="alert-circle-outline" size={14} color={SUNGA_SURFACES.errorText} />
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
    marginBottom: 10,
    marginLeft: 2,
  },
  cardsColumn: {
    gap: 10,
  },
  cardWrapper: {
    borderRadius: 16,
    borderWidth: 1.4,
    overflow: 'hidden',
  },
  cardWrapperSelected: {
    shadowColor: SUNGA_COLORS.electricBlue,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 5,
  },
  cardPressable: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    minHeight: 88,
  },
  cardPressableCompact: {
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(52, 59, 92, 0.38)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconContainerSelected: {
    backgroundColor: 'rgba(8, 127, 245, 0.18)',
  },
  radioDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.6,
    borderColor: SUNGA_COLORS.slateBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDotSelected: {
    borderColor: SUNGA_COLORS.electricBlue,
  },
  radioDotInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: SUNGA_COLORS.electricBlue,
  },
  cardTitle: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15.5,
    lineHeight: 20,
    color: SUNGA_COLORS.luminousWhite,
    marginBottom: 4,
  },
  cardTitleSelected: {
    color: SUNGA_COLORS.luminousWhite,
  },
  cardDescription: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    lineHeight: 18,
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
