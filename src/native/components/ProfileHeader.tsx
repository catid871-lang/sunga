import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { UserProfileState } from '../../data/sungaMockData';
import { getSungaAvatarPublicUrl } from '../../services/supabaseClient';
import { maskPhoneNumber } from '../../utils/sungaLogic';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS } from '../theme/typography';

interface ProfileHeaderProps {
  profile: UserProfileState;
}

export const ProfileHeader: React.FC<ProfileHeaderProps> = ({ profile }) => {
  const [imgError, setImgError] = useState(false);

  const fullName = [profile.firstName, profile.middleName, profile.lastName]
    .filter((p) => p.trim().length > 0)
    .join(' ');
  const initials = `${profile.firstName.charAt(0)}${profile.lastName.charAt(0)}`.toUpperCase();
  const isProvider = profile.accountType === 'provider';
  const avatarSrc =
    profile.avatarPublicUrl || getSungaAvatarPublicUrl(profile.avatarPath);
  const locationLabel = [profile.commune, profile.quartier]
    .filter((s) => s && s.trim().length > 0)
    .join(' · ');

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.avatar}>
          {avatarSrc && !imgError ? (
            <Image
              source={{ uri: avatarSrc }}
              style={styles.avatarImage}
              onError={() => setImgError(true)}
            />
          ) : (
            <Text style={styles.avatarText}>{initials || 'SU'}</Text>
          )}
        </View>

        <View style={styles.infoCol}>
          <Text style={styles.fullName}>{fullName || 'Utilisateur SUNGA'}</Text>

          <View style={styles.roleRow}>
            <Ionicons
              name={isProvider ? 'construct-outline' : 'person-outline'}
              size={16}
              color={SUNGA_COLORS.orangePrimary}
            />
            <Text style={styles.roleText}>
              Compte {isProvider ? 'Prestataire' : 'Client'}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.metaGrid}>
        {profile.email ? (
          <View style={styles.metaItem}>
            <Ionicons name="mail-outline" size={16} color={SUNGA_COLORS.orangePrimary} />
            <Text style={styles.metaText}>{profile.email}</Text>
          </View>
        ) : null}

        {profile.phoneDigits ? (
          <View style={styles.metaItem}>
            <Ionicons name="call-outline" size={16} color={SUNGA_COLORS.orangePrimary} />
            <Text style={styles.metaText}>
              {maskPhoneNumber(profile.dialCode, profile.phoneDigits)}
            </Text>
          </View>
        ) : null}

        <View style={styles.metaItem}>
          <Ionicons name="location-outline" size={16} color={SUNGA_COLORS.orangePrimary} />
          <Text style={styles.metaText}>
            {locationLabel ? `${locationLabel} · Kinshasa` : 'Kinshasa'}
          </Text>
        </View>

        {profile.joinedDemoDate ? (
          <View style={styles.metaItem}>
            <Ionicons name="calendar-outline" size={16} color={SUNGA_COLORS.orangePrimary} />
            <Text style={styles.metaText}>
              Membre depuis : {profile.joinedDemoDate}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: SUNGA_COLORS.cardBg,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    padding: 18,
    marginBottom: 16,
    shadowColor: SUNGA_COLORS.black,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: SUNGA_COLORS.black,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.orangePrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 22,
    color: SUNGA_COLORS.white,
  },
  infoCol: {
    flex: 1,
  },
  fullName: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 22,
    lineHeight: 28,
    color: SUNGA_COLORS.black,
  },
  roleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  roleText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    color: SUNGA_COLORS.orangePrimary,
  },
  metaGrid: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: SUNGA_COLORS.divider,
    gap: 8,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaText: {
    flex: 1,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 15,
    lineHeight: 21,
    color: SUNGA_SURFACES.textSecondary,
  },
});
