import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DemoProvider, ProviderPromotion } from '../../data/sungaMockData';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS } from '../theme/typography';
import { ProviderImage, ProviderVideoPreview } from './media/ProviderMedia';

interface VerticalCardProps {
  provider: DemoProvider;
  promotion: ProviderPromotion;
  columnWidth: number;
  onViewProfile: (provider: DemoProvider) => void;
}

interface ShowcaseVideoCardProps extends VerticalCardProps {
  onOpenVideoFullscreen: () => void;
}

const ASPECT_RATIO_MAP: Record<NonNullable<ProviderPromotion['cardAspect']>, number> = {
  '3/4': 1.32,
  '4/5': 1.24,
  '9/14': 1.52,
};

const NativeCardFooter: React.FC<{
  provider: DemoProvider;
  onViewProfile: (provider: DemoProvider) => void;
}> = ({ provider, onViewProfile }) => (
  <Pressable
    onPress={() => onViewProfile(provider)}
    style={styles.body}
    accessibilityRole="button"
    accessibilityLabel={`Ouvrir le profil de ${provider.fullName}`}
  >
    <Text style={styles.name} numberOfLines={1}>
      {provider.fullName}
    </Text>
    <Text style={styles.profession} numberOfLines={1}>
      {provider.profession}
    </Text>
    <View style={styles.locationRow}>
      <Ionicons name="location-outline" size={12} color={SUNGA_SURFACES.textMuted} />
      <Text style={styles.locationText} numberOfLines={1}>
        {provider.commune} · {provider.quartier}
      </Text>
    </View>
  </Pressable>
);

/**
 * Carte photo verticale réutilisable pour la grille 2 colonnes (React Native).
 */
export const ShowcasePhotoCard: React.FC<VerticalCardProps> = ({
  provider,
  promotion,
  columnWidth,
  onViewProfile,
}) => {
  const mediaHeight = Math.round(
    columnWidth * ASPECT_RATIO_MAP[promotion.cardAspect ?? '3/4'],
  );

  return (
    <View style={[styles.card, { width: columnWidth }]}>
      <View style={styles.mediaWrapper}>
        <Pressable
          onPress={() => onViewProfile(provider)}
          accessibilityRole="button"
          accessibilityLabel={`Ouvrir le profil de ${provider.fullName}`}
        >
          <ProviderImage
            mediaUrl={promotion.mediaUrl}
            label={promotion.mediaTitle}
            initials={provider.initials}
            accentShade={provider.accentShade}
            height={mediaHeight}
          />
        </Pressable>

        <View style={styles.topBadge}>
          <Ionicons name="sparkles" size={11} color={SUNGA_COLORS.white} />
          <Text style={styles.topBadgeText}>Mis en avant</Text>
        </View>
      </View>

      <NativeCardFooter provider={provider} onViewProfile={onViewProfile} />
    </View>
  );
};

/**
 * Carte vidéo verticale réutilisable pour la grille 2 colonnes (React Native).
 */
export const ShowcaseVideoCard: React.FC<ShowcaseVideoCardProps> = ({
  provider,
  promotion,
  columnWidth,
  onOpenVideoFullscreen,
  onViewProfile,
}) => {
  const mediaHeight = Math.round(
    columnWidth * ASPECT_RATIO_MAP[promotion.cardAspect ?? '9/14'],
  );

  return (
    <View style={[styles.card, { width: columnWidth }]}>
      <View style={styles.mediaWrapper}>
        <ProviderVideoPreview
          videoUrl={promotion.mediaUrl}
          title={promotion.mediaTitle}
          durationLabel={promotion.durationLabel}
          initials={provider.initials}
          isMuted
          onOpenFullscreen={onOpenVideoFullscreen}
          height={mediaHeight}
        />

        <View style={styles.topBadge}>
          <Ionicons name="sparkles" size={11} color={SUNGA_COLORS.white} />
          <Text style={styles.topBadgeText}>Mis en avant</Text>
        </View>
      </View>

      <NativeCardFooter provider={provider} onViewProfile={onViewProfile} />
    </View>
  );
};

interface ShowcaseCardProps extends VerticalCardProps {
  onOpenVideoFullscreen: () => void;
}

export const ShowcaseCard: React.FC<ShowcaseCardProps> = ({
  provider,
  promotion,
  columnWidth,
  onOpenVideoFullscreen,
  onViewProfile,
}) => {
  if (promotion.mediaType === 'video') {
    return (
      <ShowcaseVideoCard
        provider={provider}
        promotion={promotion}
        columnWidth={columnWidth}
        onOpenVideoFullscreen={onOpenVideoFullscreen}
        onViewProfile={onViewProfile}
      />
    );
  }

  return (
    <ShowcasePhotoCard
      provider={provider}
      promotion={promotion}
      columnWidth={columnWidth}
      onViewProfile={onViewProfile}
    />
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.white,
    overflow: 'hidden',
    marginBottom: 10,
  },
  mediaWrapper: {
    position: 'relative',
  },
  topBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 6,
    backgroundColor: SUNGA_COLORS.orangePrimary,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  topBadgeText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 11,
    color: SUNGA_COLORS.white,
  },
  body: {
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 2,
  },
  name: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    color: SUNGA_COLORS.black,
  },
  profession: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 13,
    color: SUNGA_COLORS.orangePrimary,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 2,
  },
  locationText: {
    flex: 1,
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 12,
    color: SUNGA_SURFACES.textMuted,
  },
});
