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
 * Carte réutilisable de prestataire (Accueil & Recherche) — SUNGA Orange + Noir + Blanc.
 */
export const ProviderCard: React.FC<ProviderCardProps> = ({
  provider,
  onViewProfile,
  entranceDelayMs = 60,
}) => {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(reduceMotion ? 1 : 0);
  const translateY = useSharedValue(reduceMotion ? 0 : 8);

  useEffect(() => {
    if (reduceMotion) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    opacity.value = withDelay(
      entranceDelayMs,
      withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) }),
    );
    translateY.value = withDelay(
      entranceDelayMs,
      withTiming(0, { duration: 280, easing: Easing.out(Easing.cubic) }),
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
            <Text style={styles.name}>{provider.fullName}</Text>
            {provider.isVerified ? (
              <View style={styles.verifiedBadge}>
                <Ionicons
                  name="checkmark-circle"
                  size={16}
                  color={SUNGA_COLORS.orangePrimary}
                />
                <Text style={styles.verifiedText}>Vérifié (démo)</Text>
              </View>
            ) : null}
          </View>

          <Text style={styles.profession}>{provider.profession}</Text>

          <View style={styles.metaRow}>
            <Ionicons name="location-outline" size={16} color={SUNGA_SURFACES.textMuted} />
            <Text style={styles.metaText}>
              {provider.commune} · {provider.quartier}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.divider} />

      <View style={styles.bottomRow}>
        <View style={styles.metricsCol}>
          <View style={styles.ratingRow}>
            <Ionicons name="star" size={16} color={SUNGA_COLORS.orangePrimary} />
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
    backgroundColor: SUNGA_COLORS.cardBg,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    padding: 16,
    marginBottom: 14,
    shadowColor: SUNGA_COLORS.black,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
  },
  avatarText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 18,
    color: SUNGA_COLORS.white,
  },
  mainInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  name: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 18,
    lineHeight: 24,
    color: SUNGA_COLORS.black,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: SUNGA_SURFACES.infoSurface,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.orangePrimary,
  },
  verifiedText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 13.5,
    color: SUNGA_COLORS.black,
  },
  profession: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    lineHeight: 21,
    color: SUNGA_COLORS.orangePrimary,
    marginTop: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  metaText: {
    flex: 1,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 15,
    lineHeight: 20,
    color: SUNGA_SURFACES.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: SUNGA_COLORS.divider,
    marginVertical: 14,
  },
  bottomRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  metricsCol: {
    flex: 1,
    minWidth: 150,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ratingText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 15,
    color: SUNGA_COLORS.black,
  },
  priceText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    lineHeight: 20,
    color: SUNGA_COLORS.black,
    marginTop: 4,
  },
  ctaButton: {
    minHeight: 46,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: SUNGA_COLORS.orangePrimary,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.orangePrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    color: SUNGA_COLORS.white,
  },
});
