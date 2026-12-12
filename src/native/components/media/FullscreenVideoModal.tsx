import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DemoProvider } from '../../../data/sungaMockData';
import { SUNGA_COLORS } from '../../theme/colors';
import { SUNGA_FONTS } from '../../theme/typography';

export interface NativeFullscreenVideoTarget {
  provider: DemoProvider;
  videoUrl: string;
  title: string;
  isPromoted?: boolean;
}

interface FullscreenVideoModalProps {
  target: NativeFullscreenVideoTarget | null;
  onClose: () => void;
  onViewProfile: (provider: DemoProvider) => void;
}

/**
 * Lecteur vidéo plein écran SUNGA (React Native) :
 * - Lecture / pause
 * - Contrôle du volume / muet
 * - Bouton Retour
 * - Nom du prestataire, métier et bouton « Voir le profil »
 */
export const FullscreenVideoModal: React.FC<FullscreenVideoModalProps> = ({
  target,
  onClose,
  onViewProfile,
}) => {
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);

  if (!target) return null;

  return (
    <Modal visible={Boolean(target)} animationType="fade" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.topBar}>
          <Pressable
            onPress={onClose}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Retour"
          >
            <Ionicons name="arrow-back" size={20} color={SUNGA_COLORS.white} />
            <Text style={styles.backText}>Retour</Text>
          </Pressable>

          {target.isPromoted ? (
            <View style={styles.promotedPill}>
              <Text style={styles.promotedText}>Mis en avant</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.stage}>
          <View style={styles.stageRing} />
          <Pressable
            onPress={() => setIsPlaying((prev) => !prev)}
            style={styles.centerPlayBtn}
            accessibilityRole="button"
            accessibilityLabel={isPlaying ? 'Mettre en pause' : 'Lire la vidéo'}
          >
            <Ionicons
              name={isPlaying ? 'pause' : 'play'}
              size={34}
              color={SUNGA_COLORS.white}
            />
          </Pressable>
          <Text style={styles.stageTitle}>{target.title}</Text>
          <Text style={styles.stageHint}>
            {isPlaying ? 'Lecture locale active (démo)' : 'Vidéo en pause'}
          </Text>
        </View>

        <View style={styles.bottomPanel}>
          <View style={styles.controlsRow}>
            <Pressable
              onPress={() => setIsPlaying((prev) => !prev)}
              style={styles.primaryControlBtn}
              accessibilityRole="button"
            >
              <Ionicons
                name={isPlaying ? 'pause' : 'play'}
                size={18}
                color={SUNGA_COLORS.white}
              />
              <Text style={styles.primaryControlText}>
                {isPlaying ? 'Pause' : 'Lecture'}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setIsMuted((prev) => !prev)}
              style={styles.secondaryControlBtn}
              accessibilityRole="button"
            >
              <Ionicons
                name={isMuted ? 'volume-mute' : 'volume-high'}
                size={18}
                color={SUNGA_COLORS.orangeBright}
              />
              <Text style={styles.secondaryControlText}>
                {isMuted ? 'Son coupé' : 'Volume actif'}
              </Text>
            </Pressable>
          </View>

          <View style={styles.providerCard}>
            <View style={styles.providerInfo}>
              <Text style={styles.providerName}>{target.provider.fullName}</Text>
              <Text style={styles.providerProfession}>
                {target.provider.profession} · {target.provider.commune}
              </Text>
            </View>

            <Pressable
              onPress={() => {
                onClose();
                onViewProfile(target.provider);
              }}
              style={styles.profileBtn}
              accessibilityRole="button"
            >
              <Text style={styles.profileBtnText}>Voir le profil</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: SUNGA_COLORS.black,
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 24,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 14,
  },
  backText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    color: SUNGA_COLORS.white,
  },
  promotedPill: {
    backgroundColor: SUNGA_COLORS.orangePrimary,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  promotedText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 13,
    color: SUNGA_COLORS.white,
  },
  stage: {
    flex: 1,
    alignSelf: 'center',
    aspectRatio: 9 / 16,
    maxHeight: '68%',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    backgroundColor: '#141414',
    padding: 20,
  },
  stageRing: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 2,
    borderColor: 'rgba(255,121,0,0.35)',
  },
  centerPlayBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: SUNGA_COLORS.orangePrimary,
    borderWidth: 2,
    borderColor: SUNGA_COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageTitle: {
    marginTop: 18,
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 17,
    color: SUNGA_COLORS.white,
    textAlign: 'center',
  },
  stageHint: {
    marginTop: 6,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 14,
    color: SUNGA_COLORS.border,
  },
  bottomPanel: {
    gap: 14,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryControlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: SUNGA_COLORS.orangePrimary,
    paddingHorizontal: 16,
  },
  primaryControlText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    color: SUNGA_COLORS.white,
  },
  secondaryControlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 14,
  },
  secondaryControlText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 14,
    color: SUNGA_COLORS.white,
  },
  providerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: 'rgba(255,255,255,0.1)',
    padding: 14,
  },
  providerInfo: {
    flex: 1,
  },
  providerName: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 17,
    color: SUNGA_COLORS.white,
  },
  providerProfession: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 14,
    color: SUNGA_COLORS.orangeBright,
    marginTop: 2,
  },
  profileBtn: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: SUNGA_COLORS.orangePrimary,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileBtnText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 14,
    color: SUNGA_COLORS.white,
  },
});
