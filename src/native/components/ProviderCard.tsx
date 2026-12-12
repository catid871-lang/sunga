import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { DemoProvider } from '../../data/sungaMockData';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS } from '../theme/typography';

interface ProviderCardProps {
  provider: DemoProvider;
  onViewProfile: (provider: DemoProvider) => void;
  entranceDelayMs?: number;
}

/**
 * Carte réutilisable de prestataire (Accueil & Recherche).
 * Affiche clairement le statut de démonstration et la note fictive.
 */
export const ProviderCard: React.FC<ProviderCardProps> = ({
  provider,
  onViewProfile,
  entranceDelayMs = 80,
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
      withTiming(1, { duration: 360, easing: Easing.out(Easing.cubic) }),
    );
    translateY.value = withDelay(
      entranceDelayMs,
      withTiming(0, { duration: 360, easing: Easing.out(Easing.cubic) }),
    );
  }, [entranceDelayMs, opacity, reduceMotion, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View style={[styles.card, animatedStyle]}>
      <View style={styles.topRow}>
        {/* Avatar typographique de démonstration */}
        <View
          style={[
            styles.avatar,
            { backgroundColor: provider.accentShade },
          ]}
        >
          <Text style={styles.avatarText}>{provider.initials}</Text>
        </View>

        <View style={styles.mainInfo}>
          <View style={styles.nameRow}>
            <Text numberOfLines={1} style={styles.name}>
              {provider.fullName}
            </Text>
            {provider.isVerified ? (
              <View style={styles.verifiedBadge}>
                <Ionicons
                  name="checkmark-circle"
                  size={15}
                  color={SUNGA_COLORS.electricBlue}
                />
                <Text style={styles.verifiedText}>Vérifié (démo)</Text>
              </View>
            ) : null}
          </View>

          <Text numberOfLines={1} style={styles.profession}>
            {provider.profession}
          </Text>

          <View style={styles.metaRow}>
            <Ionicons name="location-outline" size={13} color={SUNGA_SURFACES.textMuted} />
            <Text numberOfLines={1} style={styles.metaText}>
              {provider.commune} · {provider.quartier}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.divider} />

      <View style={styles.bottomRow}>
        <View style={styles.metricsCol}>
          <View style={styles.ratingRow}>
            <Ionicons name="star" size={14} color={SUNGA_COLORS.electricBlue} />
            <Text style={styles.ratingText}>
              {provider.rating.toFixed(1)} ({provider.reviewCount} avis démo)
            </Text>
          </View>
          <Text style={styles.priceText}>{provider.priceLabel}</Text>
        </View>

        <Pressable
          onPress={() => onViewProfile(provider)}
          style={styles.ctaButton}
          accessibilityRole="button"
          accessibilityLabel={`Voir le profil de ${provider.fullName}`}
        >
          <Text style={styles.ctaText}>Voir le profil</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: SUNGA_SURFACES.glassBackground,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(52, 59, 92, 0.85)',
    padding: 15,
    marginBottom: 12,
    shadowColor: SUNGA_COLORS.electricBlue,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 4,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(245, 247, 255, 0.2)',
  },
  avatarText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 16,
    color: SUNGA_COLORS.luminousWhite,
  },
  mainInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  name: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 16,
    color: SUNGA_COLORS.luminousWhite,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  verifiedText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 11.5,
    color: SUNGA_COLORS.electricBlue,
  },
  profession: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13.5,
    color: SUNGA_SURFACES.textSecondary,
    marginTop: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  metaText: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 12.5,
    color: SUNGA_SURFACES.textMuted,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(52, 59, 92, 0.5)',
    marginVertical: 12,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  metricsCol: {
    flex: 1,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  ratingText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 12.5,
    color: SUNGA_COLORS.luminousWhite,
  },
  priceText: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 12.5,
    color: SUNGA_SURFACES.textSecondary,
    marginTop: 3,
  },
  ctaButton: {
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: SUNGA_COLORS.electricBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 13,
    color: SUNGA_COLORS.luminousWhite,
  },
});
