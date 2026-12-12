import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DEMO_PROMOTIONS, DemoProvider } from '../../data/sungaMockData';
import { isPromotionActive } from '../../utils/sungaLogic';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS } from '../theme/typography';
import {
  FullscreenVideoModal,
  NativeFullscreenVideoTarget,
} from './media/FullscreenVideoModal';
import {
  ProviderImage,
  ProviderVideoPreview,
  RealisationGallery,
} from './media/ProviderMedia';
import { PrimaryButton } from './PrimaryButton';

interface ProviderDetailModalProps {
  provider: DemoProvider | null;
  onClose: () => void;
  onStartChat: (provider: DemoProvider) => void;
}

/**
 * Écran complet du profil professionnel du prestataire (React Native) :
 * photo, nom, métier, présentation, vidéo plein écran, galerie de réalisations,
 * compétences, expérience, tarifs, zone d'intervention, disponibilité, vérification,
 * avis clients (démo) et bouton « Contacter ».
 */
export const ProviderDetailModal: React.FC<ProviderDetailModalProps> = ({
  provider,
  onClose,
  onStartChat,
}) => {
  const [previewMuted, setPreviewMuted] = useState(true);
  const [fullscreenVideo, setFullscreenVideo] = useState<NativeFullscreenVideoTarget | null>(
    null,
  );

  const isPromotedActive = useMemo(() => {
    if (!provider) return false;
    return DEMO_PROMOTIONS.some(
      (promo) => promo.providerId === provider.id && isPromotionActive(promo),
    );
  }, [provider]);

  if (!provider) return null;

  return (
    <Modal
      visible={Boolean(provider)}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <Text style={styles.headerTitle}>
              Profil professionnel · Démo
            </Text>
            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Fermer le profil du prestataire"
            >
              <Ionicons name="close" size={24} color={SUNGA_COLORS.black} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Photo de profil */}
            <ProviderImage
              mediaUrl={provider.avatarMediaUrl}
              label={`Photo professionnelle · ${provider.fullName}`}
              initials={provider.initials}
              accentShade={provider.accentShade}
              height={168}
            />

            {/* Identité, métier, vérification */}
            <View style={styles.identityBlock}>
              <View style={styles.nameRow}>
                <Text style={styles.name}>{provider.fullName}</Text>
                {provider.isVerified ? (
                  <View style={styles.verifiedBadge}>
                    <Ionicons
                      name="checkmark-circle"
                      size={14}
                      color={SUNGA_COLORS.orangePrimary}
                    />
                    <Text style={styles.verifiedText}>Vérifié (démo)</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.profession}>{provider.profession}</Text>
              <Text style={styles.zone}>
                {provider.commune} · {provider.quartier}
              </Text>
            </View>

            {/* Statistiques clés */}
            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={styles.statValue}>★ {provider.rating.toFixed(1)}</Text>
                <Text style={styles.statLabel}>{provider.reviewCount} avis démo</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statValue}>{provider.yearsExperience} ans</Text>
                <Text style={styles.statLabel}>Expérience</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statValue}>
                  {provider.isVerified ? 'Vérifié' : 'Standard'}
                </Text>
                <Text style={styles.statLabel}>Vérification</Text>
              </View>
            </View>

            {/* Présentation */}
            <Text style={styles.sectionTitle}>Présentation</Text>
            <Text style={styles.bodyText}>{provider.bio}</Text>

            {/* Vidéo de présentation */}
            <Text style={styles.sectionTitle}>Vidéo de présentation</Text>
            <ProviderVideoPreview
              videoUrl={provider.videoMediaUrl}
              title={provider.videoDemoTitle}
              durationLabel={provider.videoMediaUrl ? '0:04' : undefined}
              initials={provider.initials}
              isMuted={previewMuted}
              onToggleMute={() => setPreviewMuted((m) => !m)}
              onOpenFullscreen={() => {
                if (!provider.videoMediaUrl) return;
                setFullscreenVideo({
                  provider,
                  videoUrl: provider.videoMediaUrl,
                  title: provider.videoDemoTitle,
                  isPromoted: isPromotedActive,
                });
              }}
              height={168}
            />

            {/* Galerie de réalisations */}
            <Text style={styles.sectionTitle}>Galerie de réalisations</Text>
            <RealisationGallery items={provider.realisationGallery} />

            {/* Compétences */}
            <Text style={styles.sectionTitle}>Compétences</Text>
            <Text style={styles.bodyText}>{provider.skills.join(' · ')}</Text>

            {/* Tarifs, Zone, Disponibilité */}
            <View style={styles.detailsCard}>
              <Text style={styles.detailHeading}>Tarifs</Text>
              <Text style={styles.highlightText}>{provider.priceLabel}</Text>

              <Text style={styles.detailHeading}>Zone d&apos;intervention</Text>
              <Text style={styles.bodyText}>{provider.interventionZone}</Text>

              <Text style={styles.detailHeading}>Disponibilité</Text>
              <Text style={styles.bodyText}>{provider.availabilitySchedule}</Text>
            </View>

            {/* Avis clients (démo) */}
            <Text style={styles.sectionTitle}>Avis clients (démonstration)</Text>
            {provider.demoReviews.map((rev) => (
              <View key={rev.id} style={styles.reviewCard}>
                <View style={styles.reviewHeader}>
                  <Text style={styles.reviewAuthor}>{rev.author}</Text>
                  <Text style={styles.reviewScore}>★ {rev.rating.toFixed(1)}</Text>
                </View>
                <Text style={styles.reviewBody}>{rev.comment}</Text>
                <Text style={styles.reviewMeta}>
                  {rev.commune} · {rev.dateLabel}
                </Text>
              </View>
            ))}
          </ScrollView>

          <View style={styles.footer}>
            <PrimaryButton
              title="Contacter"
              onPress={() => onStartChat(provider)}
              entranceDelayMs={0}
            />
          </View>
        </View>
      </View>

      <FullscreenVideoModal
        target={fullscreenVideo}
        onClose={() => setFullscreenVideo(null)}
        onViewProfile={() => setFullscreenVideo(null)}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: SUNGA_SURFACES.modalBackdrop,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: SUNGA_COLORS.white,
    borderTopWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    borderRadius: 24,
    padding: 20,
    maxHeight: '92%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  headerTitle: {
    flex: 1,
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    color: SUNGA_COLORS.orangePrimary,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: SUNGA_COLORS.lightGray,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityBlock: {
    marginTop: 14,
    marginBottom: 14,
  },
  nameRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  name: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 22,
    lineHeight: 28,
    color: SUNGA_COLORS.black,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.orangePrimary,
    backgroundColor: SUNGA_SURFACES.infoSurface,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  verifiedText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 12,
    color: SUNGA_COLORS.black,
  },
  profession: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 16,
    color: SUNGA_COLORS.orangePrimary,
    marginTop: 2,
  },
  zone: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 15,
    color: SUNGA_SURFACES.textSecondary,
    marginTop: 2,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  statBox: {
    flex: 1,
    minWidth: 94,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.lightGray,
    padding: 10,
    alignItems: 'center',
  },
  statValue: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    color: SUNGA_COLORS.black,
  },
  statLabel: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    color: SUNGA_SURFACES.textSecondary,
    marginTop: 2,
    textAlign: 'center',
  },
  sectionTitle: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 16,
    color: SUNGA_COLORS.black,
    marginTop: 16,
    marginBottom: 6,
  },
  bodyText: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 15,
    lineHeight: 22,
    color: SUNGA_SURFACES.textSecondary,
  },
  detailsCard: {
    marginTop: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.lightGray,
    padding: 14,
    gap: 6,
  },
  detailHeading: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 13,
    color: SUNGA_COLORS.black,
    marginTop: 4,
  },
  highlightText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 16,
    color: SUNGA_COLORS.orangePrimary,
  },
  reviewCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.white,
    padding: 12,
    marginBottom: 8,
  },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reviewAuthor: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 14,
    color: SUNGA_COLORS.black,
  },
  reviewScore: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 14,
    color: SUNGA_COLORS.orangePrimary,
  },
  reviewBody: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 14,
    lineHeight: 20,
    color: SUNGA_SURFACES.textSecondary,
    marginTop: 4,
  },
  reviewMeta: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 12,
    color: SUNGA_SURFACES.textMuted,
    marginTop: 4,
  },
  footer: {
    marginTop: 14,
  },
});
