import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { UserProfileState } from '../../data/sungaMockData';
import { maskPhoneNumber } from '../../utils/sungaLogic';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS } from '../theme/typography';

interface ProfileHeaderProps {
  profile: UserProfileState;
}

export const ProfileHeader: React.FC<ProfileHeaderProps> = ({ profile }) => {
  const fullName = [profile.firstName, profile.middleName, profile.lastName]
    .filter((p) => p.trim().length > 0)
    .join(' ');
  const initials = `${profile.firstName.charAt(0)}${profile.lastName.charAt(0)}`.toUpperCase();
  const isProvider = profile.accountType === 'provider';

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials || 'SU'}</Text>
        </View>

        <View style={styles.infoCol}>
          <Text numberOfLines={2} style={styles.fullName}>
            {fullName}
          </Text>

          <View style={styles.roleRow}>
            <Ionicons
              name={isProvider ? 'construct-outline' : 'person-outline'}
              size={14}
              color={SUNGA_COLORS.electricBlue}
            />
            <Text style={styles.roleText}>
              Compte {isProvider ? 'Prestataire' : 'Client'}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.metaGrid}>
        <View style={styles.metaItem}>
          <Ionicons name="call-outline" size={14} color={SUNGA_SURFACES.textMuted} />
          <Text style={styles.metaText}>
            {maskPhoneNumber(profile.dialCode, profile.phoneDigits)}
          </Text>
        </View>

        <View style={styles.metaItem}>
          <Ionicons name="location-outline" size={14} color={SUNGA_SURFACES.textMuted} />
          <Text style={styles.metaText}>
            {profile.commune} · {profile.quartier}
          </Text>
        </View>

        <View style={styles.metaItem}>
          <Ionicons name="calendar-outline" size={14} color={SUNGA_SURFACES.textMuted} />
          <Text style={styles.metaText}>
            Inscrit : {profile.joinedDemoDate}
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: SUNGA_SURFACES.glassBackground,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: SUNGA_SURFACES.glassHighlightBorder,
    padding: 18,
    marginBottom: 16,
    shadowColor: SUNGA_COLORS.electricBlue,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.14,
    shadowRadius: 20,
    elevation: 6,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 62,
    height: 62,
    borderRadius: 20,
    backgroundColor: SUNGA_COLORS.deepNeonBlue,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.electricBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 22,
    color: SUNGA_COLORS.luminousWhite,
  },
  infoCol: {
    flex: 1,
  },
  fullName: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 20,
    lineHeight: 25,
    color: SUNGA_COLORS.luminousWhite,
  },
  roleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  roleText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 13.5,
    color: SUNGA_COLORS.electricBlue,
  },
  metaGrid: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(52, 59, 92, 0.55)',
    gap: 6,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaText: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    color: SUNGA_SURFACES.textSecondary,
  },
});
