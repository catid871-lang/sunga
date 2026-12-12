import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { RealisationMediaItem } from '../../../data/sungaMockData';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../../theme/colors';
import { SUNGA_FONTS } from '../../theme/typography';

interface ProviderImageProps {
  mediaUrl?: string;
  label: string;
  initials?: string;
  accentShade?: string;
  height?: number;
}

/**
 * Composant réutilisable d'image prestataire (React Native)
 * avec états de chargement léger, absence et repli visuel sans réseau.
 */
export const ProviderImage: React.FC<ProviderImageProps> = ({
  mediaUrl,
  label,
  initials = 'SG',
  accentShade = SUNGA_COLORS.orangePrimary,
  height = 176,
}) => {
  const [hasError] = useState(!mediaUrl);

  return (
    <View style={[styles.imageFrame, { height, backgroundColor: hasError ? SUNGA_COLORS.lightGray : '#181818' }]}>
      <View style={[styles.badgeCircle, { backgroundColor: accentShade }]}>
        <Text style={styles.badgeText}>{initials}</Text>
      </View>
      <View style={styles.captionBar}>
        <Ionicons
          name={hasError ? 'image-outline' : 'checkmark-circle'}
          size={16}
          color={SUNGA_COLORS.orangePrimary}
        />
        <Text style={styles.captionText} numberOfLines={1}>
          {hasError ? 'Média indisponible (démo)' : label}
        </Text>
      </View>
    </View>
  );
};

interface ProviderVideoPreviewProps {
  videoUrl?: string;
  title: string;
  durationLabel?: string;
  initials?: string;
  isMuted: boolean;
  onToggleMute?: () => void;
  onOpenFullscreen: () => void;
  height?: number;
}

/**
 * Composant réutilisable d'aperçu vidéo avec icône de lecture visible
 * et ouverture du lecteur plein écran (optimisé Android modeste).
 */
export const ProviderVideoPreview: React.FC<ProviderVideoPreviewProps> = ({
  videoUrl,
  title,
  durationLabel,
  initials = 'PN',
  isMuted,
  onToggleMute,
  onOpenFullscreen,
  height = 186,
}) => {
  if (!videoUrl) {
    return (
      <View style={[styles.emptyBox, { height }]}>
        <Ionicons name="videocam-off-outline" size={26} color={SUNGA_SURFACES.textMuted} />
        <Text style={styles.emptyText}>Aucune vidéo de présentation disponible</Text>
      </View>
    );
  }

  return (
    <Pressable
      onPress={onOpenFullscreen}
      style={[styles.videoFrame, { height }]}
      accessibilityRole="button"
      accessibilityLabel={`Lire la vidéo en plein écran : ${title}`}
    >
      <View style={styles.videoDecorCircle} />
      <View style={styles.videoTopBadge}>
        <Text style={styles.videoTopBadgeText}>{initials}</Text>
      </View>

      <View style={styles.playButton}>
        <Ionicons name="play" size={26} color={SUNGA_COLORS.white} />
      </View>

      <View style={styles.videoFooter}>
        <View style={styles.videoPill}>
          <Ionicons name="videocam" size={14} color={SUNGA_COLORS.white} />
          <Text style={styles.videoPillText}>
            Vidéo{durationLabel ? ` · ${durationLabel}` : ''}
          </Text>
        </View>

        {onToggleMute ? (
          <Pressable
            onPress={onToggleMute}
            style={styles.muteBtn}
            accessibilityRole="button"
            accessibilityLabel={isMuted ? 'Activer le son' : 'Couper le son'}
          >
            <Ionicons
              name={isMuted ? 'volume-mute' : 'volume-high'}
              size={16}
              color={SUNGA_COLORS.white}
            />
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
};

interface RealisationGalleryProps {
  items: readonly RealisationMediaItem[];
}

/**
 * Galerie réutilisable des réalisations (React Native).
 */
export const RealisationGallery: React.FC<RealisationGalleryProps> = ({ items }) => {
  if (!items || items.length === 0) {
    return (
      <View style={styles.emptyBox}>
        <Ionicons name="images-outline" size={24} color={SUNGA_SURFACES.textMuted} />
        <Text style={styles.emptyText}>Aucune réalisation publiée (démo)</Text>
      </View>
    );
  }

  return (
    <View style={styles.galleryList}>
      {items.map((item, idx) => (
        <View key={item.id} style={styles.galleryCard}>
          <View style={styles.galleryThumb}>
            <Text style={styles.galleryIndex}>0{idx + 1}</Text>
            <Ionicons name="images-outline" size={22} color={SUNGA_COLORS.orangePrimary} />
          </View>
          <View style={styles.galleryCopy}>
            <Text style={styles.galleryTitle}>{item.title}</Text>
            <Text style={styles.galleryCaption}>{item.caption}</Text>
          </View>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  imageFrame: {
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  badgeCircle: {
    width: 54,
    height: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 20,
    color: SUNGA_COLORS.white,
  },
  captionBar: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    backgroundColor: SUNGA_COLORS.white,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  captionText: {
    flex: 1,
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 13,
    color: SUNGA_COLORS.black,
  },
  videoFrame: {
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: '#161616',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoDecorCircle: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    borderWidth: 2,
    borderColor: 'rgba(255, 121, 0, 0.35)',
  },
  videoTopBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: SUNGA_COLORS.orangePrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoTopBadgeText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 13,
    color: SUNGA_COLORS.white,
  },
  playButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: SUNGA_COLORS.orangePrimary,
    borderWidth: 2,
    borderColor: SUNGA_COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoFooter: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  videoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(0,0,0,0.8)',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  videoPillText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 12,
    color: SUNGA_COLORS.white,
  },
  muteBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(0,0,0,0.8)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.lightGray,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  emptyText: {
    marginTop: 6,
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 14,
    color: SUNGA_SURFACES.textSecondary,
    textAlign: 'center',
  },
  galleryList: {
    gap: 10,
  },
  galleryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.lightGray,
    padding: 12,
  },
  galleryThumb: {
    width: 54,
    height: 54,
    borderRadius: 12,
    backgroundColor: SUNGA_COLORS.white,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  galleryIndex: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 11,
    color: SUNGA_COLORS.black,
  },
  galleryCopy: {
    flex: 1,
  },
  galleryTitle: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    color: SUNGA_COLORS.black,
  },
  galleryCaption: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 14,
    color: SUNGA_SURFACES.textSecondary,
    marginTop: 2,
  },
});
