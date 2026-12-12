import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DemoProvider } from '../../data/sungaMockData';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS, SUNGA_TYPOGRAPHY } from '../theme/typography';
import { PrimaryButton } from './PrimaryButton';

interface ProviderDetailModalProps {
  provider: DemoProvider | null;
  onClose: () => void;
  onStartChat: (provider: DemoProvider) => void;
}

export const ProviderDetailModal: React.FC<ProviderDetailModalProps> = ({
  provider,
  onClose,
  onStartChat,
}) => {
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
            <Text style={[SUNGA_TYPOGRAPHY.label, styles.headerTitle]}>
              Profil prestataire (démonstration)
            </Text>
            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Fermer le profil du prestataire"
            >
              <Ionicons name="close" size={22} color={SUNGA_COLORS.luminousWhite} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <View style={styles.identityRow}>
              <View style={[styles.avatar, { backgroundColor: provider.accentShade }]}>
                <Text style={styles.avatarText}>{provider.initials}</Text>
              </View>
              <View style={styles.identityText}>
                <Text style={styles.name}>{provider.fullName}</Text>
                <Text style={styles.profession}>{provider.profession}</Text>
                <Text style={styles.zone}>
                  {provider.commune} · {provider.quartier}
                </Text>
              </View>
            </View>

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
                <Text style={styles.statLabel}>Statut démo</Text>
              </View>
            </View>

            <Text style={styles.sectionTitle}>À propos</Text>
            <Text style={styles.bodyText}>{provider.bio}</Text>

            <Text style={styles.sectionTitle}>Compétences</Text>
            <Text style={styles.bodyText}>{provider.skills.join(' · ')}</Text>

            <Text style={styles.sectionTitle}>Tarif indicatif</Text>
            <Text style={styles.highlightText}>{provider.priceLabel}</Text>

            <Text style={styles.sectionTitle}>Présentation & réalisations (démo)</Text>
            <View style={styles.demoMediaBox}>
              <Ionicons name="videocam-outline" size={18} color={SUNGA_COLORS.electricBlue} />
              <Text style={styles.bodyText}>{provider.videoDemoTitle}</Text>
            </View>
            {provider.portfolioPlaceholders.map((item) => (
              <View key={item} style={styles.demoMediaBox}>
                <Ionicons name="images-outline" size={18} color={SUNGA_SURFACES.textSecondary} />
                <Text style={styles.bodyText}>{item}</Text>
              </View>
            ))}
          </ScrollView>

          <View style={styles.footer}>
            <PrimaryButton
              title="Envoyer un message (démo)"
              onPress={() => onStartChat(provider)}
              entranceDelayMs={0}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: SUNGA_COLORS.midnightBlue,
    borderTopWidth: 1,
    borderColor: SUNGA_COLORS.slateBlue,
    borderRadius: 24,
    padding: 20,
    maxHeight: '86%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  headerTitle: {
    fontSize: 15,
    color: SUNGA_COLORS.electricBlue,
  },
  closeBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 16,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 20,
    color: SUNGA_COLORS.luminousWhite,
  },
  identityText: {
    flex: 1,
  },
  name: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 19,
    color: SUNGA_COLORS.luminousWhite,
  },
  profession: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 14,
    color: SUNGA_COLORS.electricBlue,
    marginTop: 2,
  },
  zone: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    color: SUNGA_SURFACES.textSecondary,
    marginTop: 2,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  statBox: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.slateBlue,
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
    padding: 10,
    alignItems: 'center',
  },
  statValue: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 14,
    color: SUNGA_COLORS.luminousWhite,
  },
  statLabel: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 11,
    color: SUNGA_SURFACES.textMuted,
    marginTop: 2,
  },
  sectionTitle: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 13.5,
    color: SUNGA_COLORS.luminousWhite,
    marginTop: 12,
    marginBottom: 4,
  },
  bodyText: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13.5,
    lineHeight: 19,
    color: SUNGA_SURFACES.textSecondary,
  },
  highlightText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    color: SUNGA_COLORS.electricBlue,
  },
  demoMediaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(52, 59, 92, 0.7)',
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    padding: 10,
    marginTop: 6,
  },
  footer: {
    marginTop: 16,
  },
});
