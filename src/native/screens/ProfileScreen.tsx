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
import { KINSHASA_COMMUNES } from '../../data/kinshasaCommunes';
import { UserProfileState } from '../../data/sungaMockData';
import { formatPhoneDisplay, sanitizePhoneDigits } from '../../utils/authValidation';
import {
  maskPhoneNumber,
  ProfileEditValidationErrors,
  validateProfileEdit,
} from '../../utils/sungaLogic';
import { AuthInput, SelectOptionItem } from '../components/AuthInput';
import { PrimaryButton } from '../components/PrimaryButton';
import { ProfileHeader } from '../components/ProfileHeader';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS } from '../theme/typography';

interface ProfileScreenProps {
  profile: UserProfileState;
  onUpdateProfile: (next: UserProfileState) => void;
  onSignOutToLogin?: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  profile,
  onUpdateProfile,
  onSignOutToLogin,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<UserProfileState>(profile);
  const [errors, setErrors] = useState<ProfileEditValidationErrors>({});
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const communeOptions = useMemo<readonly SelectOptionItem[]>(
    () =>
      KINSHASA_COMMUNES.map((c) => ({
        id: c.id,
        label: c.name,
        subtitle: c.city,
      })),
    [],
  );

  const openEditor = () => {
    setDraft(profile);
    setErrors({});
    setIsEditing(true);
  };

  const handleSave = () => {
    const check = validateProfileEdit(draft);
    if (!check.isValid) {
      setErrors(check.errors);
      return;
    }
    onUpdateProfile(draft);
    setIsEditing(false);
    setSavedBanner('Profil mis à jour localement (démonstration en mémoire).');
  };

  const isProvider = profile.accountType === 'provider';

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <ProfileHeader profile={profile} />

      {savedBanner ? (
        <View style={styles.savedBanner}>
          <Ionicons name="checkmark-circle-outline" size={18} color={SUNGA_COLORS.electricBlue} />
          <Text style={styles.savedBannerText}>{savedBanner}</Text>
        </View>
      ) : null}

      {/* Informations personnelles */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Informations personnelles</Text>

        <InfoRow label="Nom" value={profile.lastName} />
        <InfoRow label="Postnom" value={profile.middleName || 'Non renseigné'} />
        <InfoRow label="Prénom" value={profile.firstName} />
        <InfoRow
          label="Téléphone"
          value={maskPhoneNumber(profile.dialCode, profile.phoneDigits)}
        />
        <InfoRow label="Commune" value={profile.commune} />
        <InfoRow label="Quartier" value={profile.quartier} isLast />
      </View>

      {/* Section dédiée uniquement aux comptes Prestataire */}
      {isProvider ? (
        <View style={styles.sectionCard}>
          <View style={styles.providerHead}>
            <Text style={styles.sectionTitle}>Profil Prestataire</Text>
            <Text style={styles.verifiedText}>
              {profile.providerDetails.isVerifiedDemo
                ? 'Vérifié (démo)'
                : 'Standard (démo)'}
            </Text>
          </View>

          <InfoRow label="Métier principal" value={profile.providerDetails.mainProfession} />
          <InfoRow label="Compétences" value={profile.providerDetails.skills} />
          <InfoRow label="Expérience" value={profile.providerDetails.yearsExperience} />
          <InfoRow label="Description" value={profile.providerDetails.description} />
          <InfoRow label="Tarifs indicatifs" value={profile.providerDetails.indicativeRates} />
          <InfoRow label="Zone d'intervention" value={profile.providerDetails.interventionZone} />
          <InfoRow label="Disponibilité" value={profile.providerDetails.availability} />
          <InfoRow label="Présentation vidéo" value={profile.providerDetails.videoDemoLabel} />
          <InfoRow
            label="Portfolio (démo)"
            value={profile.providerDetails.portfolioLabels.join(' · ')}
            isLast
          />
        </View>
      ) : null}

      <PrimaryButton
        title="Modifier mon profil"
        onPress={openEditor}
        entranceDelayMs={60}
      />

      {onSignOutToLogin ? (
        <Pressable
          onPress={onSignOutToLogin}
          style={styles.logoutBtn}
          accessibilityRole="button"
        >
          <Text style={styles.logoutText}>Revenir à l'écran de connexion</Text>
        </Pressable>
      ) : null}

      {/* Formulaire local de modification */}
      <Modal
        visible={isEditing}
        transparent
        animationType="slide"
        onRequestClose={() => setIsEditing(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Modifier mon profil</Text>
              <Pressable
                onPress={() => setIsEditing(false)}
                style={styles.closeBtn}
                accessibilityRole="button"
                accessibilityLabel="Fermer l'édition du profil"
              >
                <Ionicons name="close" size={22} color={SUNGA_COLORS.luminousWhite} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <AuthInput
                label="Nom"
                leftIconName="person-outline"
                value={draft.lastName}
                onChangeText={(lastName) => setDraft((p) => ({ ...p, lastName }))}
                error={errors.lastName}
                entranceDelayMs={0}
              />
              <AuthInput
                label="Postnom"
                leftIconName="person-outline"
                value={draft.middleName}
                onChangeText={(middleName) => setDraft((p) => ({ ...p, middleName }))}
                entranceDelayMs={0}
              />
              <AuthInput
                label="Prénom"
                leftIconName="person-outline"
                value={draft.firstName}
                onChangeText={(firstName) => setDraft((p) => ({ ...p, firstName }))}
                error={errors.firstName}
                entranceDelayMs={0}
              />
              <AuthInput
                label="Téléphone"
                leftIconName="call-outline"
                keyboardType="phone-pad"
                value={formatPhoneDisplay(draft.phoneDigits, 9)}
                onChangeText={(val) =>
                  setDraft((p) => ({ ...p, phoneDigits: sanitizePhoneDigits(val).slice(0, 9) }))
                }
                error={errors.phoneDigits}
                entranceDelayMs={0}
              />
              <AuthInput
                label="Commune"
                leftIconName="location-outline"
                value={draft.commune}
                placeholder="Sélectionnez votre commune"
                selectOptions={communeOptions}
                selectModalTitle="Communes de Kinshasa"
                searchable
                onSelectOption={(opt) => setDraft((p) => ({ ...p, commune: opt.label }))}
                error={errors.commune}
                entranceDelayMs={0}
              />
              <AuthInput
                label="Quartier"
                leftIconName="map-outline"
                value={draft.quartier}
                onChangeText={(quartier) => setDraft((p) => ({ ...p, quartier }))}
                error={errors.quartier}
                entranceDelayMs={0}
              />

              {draft.accountType === 'provider' ? (
                <>
                  <AuthInput
                    label="Métier principal"
                    leftIconName="construct-outline"
                    value={draft.providerDetails.mainProfession}
                    onChangeText={(mainProfession) =>
                      setDraft((p) => ({
                        ...p,
                        providerDetails: { ...p.providerDetails, mainProfession },
                      }))
                    }
                    error={errors.mainProfession}
                    entranceDelayMs={0}
                  />
                  <AuthInput
                    label="Compétences"
                    leftIconName="list-outline"
                    value={draft.providerDetails.skills}
                    onChangeText={(skills) =>
                      setDraft((p) => ({
                        ...p,
                        providerDetails: { ...p.providerDetails, skills },
                      }))
                    }
                    entranceDelayMs={0}
                  />
                  <AuthInput
                    label="Tarifs indicatifs"
                    leftIconName="cash-outline"
                    value={draft.providerDetails.indicativeRates}
                    onChangeText={(indicativeRates) =>
                      setDraft((p) => ({
                        ...p,
                        providerDetails: { ...p.providerDetails, indicativeRates },
                      }))
                    }
                    entranceDelayMs={0}
                  />
                </>
              ) : null}

              <PrimaryButton
                title="Enregistrer localement"
                onPress={handleSave}
                entranceDelayMs={0}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const InfoRow: React.FC<{ label: string; value: string; isLast?: boolean }> = ({
  label,
  value,
  isLast = false,
}) => (
  <View style={[styles.infoRow, isLast && styles.infoRowLast]}>
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={styles.infoValue}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 28,
  },
  savedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: SUNGA_SURFACES.infoBorder,
    backgroundColor: SUNGA_SURFACES.infoSurface,
    padding: 12,
    marginBottom: 14,
  },
  savedBannerText: {
    flex: 1,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    color: SUNGA_COLORS.luminousWhite,
  },
  sectionCard: {
    backgroundColor: SUNGA_SURFACES.glassBackground,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(52, 59, 92, 0.85)',
    padding: 16,
    marginBottom: 16,
  },
  providerHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  sectionTitle: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 16,
    color: SUNGA_COLORS.luminousWhite,
    marginBottom: 8,
  },
  verifiedText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 12.5,
    color: SUNGA_COLORS.electricBlue,
    marginBottom: 8,
  },
  infoRow: {
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(52, 59, 92, 0.45)',
  },
  infoRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  infoLabel: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 12,
    color: SUNGA_SURFACES.textMuted,
  },
  infoValue: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 14.5,
    color: SUNGA_COLORS.luminousWhite,
    marginTop: 2,
  },
  logoutBtn: {
    marginTop: 14,
    minHeight: 46,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.slateBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 14,
    color: SUNGA_SURFACES.textSecondary,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.82)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: SUNGA_COLORS.midnightBlue,
    borderTopWidth: 1,
    borderColor: SUNGA_COLORS.slateBlue,
    borderRadius: 24,
    padding: 20,
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 18,
    color: SUNGA_COLORS.luminousWhite,
  },
  closeBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
