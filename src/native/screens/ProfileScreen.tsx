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
import { ProviderImage } from '../components/media/ProviderMedia';
import { PrimaryButton } from '../components/PrimaryButton';
import { ProfileHeader } from '../components/ProfileHeader';
import { S1Badge } from '../components/S1Badge';
import { S1Logo } from '../components/S1Logo';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS } from '../theme/typography';
import { S1CenterScreen } from './S1CenterScreen';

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
  const [showS1Center, setShowS1Center] = useState(false);
  const [draft, setDraft] = useState<UserProfileState>(profile);
  const [errors, setErrors] = useState<ProfileEditValidationErrors>({});
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [promoPaymentNotice, setPromoPaymentNotice] = useState(false);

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
    setSavedBanner('Profil mis à jour.');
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
          <Ionicons name="checkmark-circle-outline" size={20} color={SUNGA_COLORS.orangePrimary} />
          <Text style={styles.savedBannerText}>{savedBanner}</Text>
        </View>
      ) : null}

      {/* Informations personnelles */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Informations personnelles</Text>

        <InfoRow label="Nom" value={profile.lastName} />
        <InfoRow label="Postnom" value={profile.middleName || 'Non renseigné'} />
        <InfoRow label="Prénom" value={profile.firstName} />
        <InfoRow label="Email" value={profile.email || 'Non connecté'} />
        <InfoRow
          label="Téléphone (optionnel)"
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
            <View style={styles.verifiedPill}>
              <Ionicons
                name={profile.providerDetails.isVerifiedDemo ? 'checkmark-circle' : 'person-circle-outline'}
                size={16}
                color={SUNGA_COLORS.orangePrimary}
              />
              <Text style={styles.verifiedText}>
                {profile.providerDetails.verificationBadgeStatus === 'verified'
                  ? 'Vérifié'
                  : 'Standard'}
              </Text>
            </View>
          </View>

          <InfoRow label="Métier principal" value={profile.providerDetails.mainProfession || 'Non renseigné'} />
          <InfoRow label="Compétences" value={profile.providerDetails.skills || 'Non renseignées'} />
          <InfoRow label="Expérience" value={profile.providerDetails.yearsExperience || 'Non renseignée'} />
          <InfoRow label="Description" value={profile.providerDetails.description || 'Non renseignée'} />
          <InfoRow label="Tarifs indicatifs" value={profile.providerDetails.indicativeRates || 'Non renseignés'} />
          <InfoRow label="Zone d'intervention" value={profile.providerDetails.interventionZone || 'Non renseignée'} />
          <InfoRow label="Disponibilité" value={profile.providerDetails.availability || 'Non renseignée'} />
          <InfoRow label="Présentation vidéo" value={profile.providerDetails.videoDemoLabel || 'Aucune vidéo'} />
          <InfoRow
            label="Portfolio"
            value={
              profile.providerDetails.portfolioLabels.length > 0
                ? profile.providerDetails.portfolioLabels.join(' · ')
                : 'Aucune réalisation'
            }
            isLast
          />
        </View>
      ) : null}

      {/* Section dédiée : « Ma visibilité sur SUNGA » */}
      {isProvider ? (
        <View style={styles.visibilityCard}>
          <View style={styles.providerHead}>
            <Text style={styles.sectionTitle}>Ma visibilité sur SUNGA</Text>
            <S1Badge size="sm" />
          </View>

          <InfoRow
            label="Statut actuel de mise en avant"
            value={
              profile.providerDetails.promotionStatus === 'active'
                ? 'Active — visible dans À LA UNE'
                : profile.providerDetails.promotionStatus === 'expired'
                  ? 'Expirée'
                  : 'Inactive (Offre gratuite standard)'
            }
          />
          <InfoRow
            label="Date de début"
            value={profile.providerDetails.promotionStartDate || '—'}
          />
          <InfoRow
            label="Date d'expiration"
            value={profile.providerDetails.promotionEndDate || '—'}
          />
          <InfoRow
            label="Médias utilisés"
            value={profile.providerDetails.videoDemoLabel}
            isLast
          />

          <Text style={styles.previewLabel}>Aperçu de la carte publicitaire</Text>
          <View style={styles.adPreviewCard}>
            <ProviderImage
              mediaUrl={profile.providerDetails.promotionMediaUrl}
              label={profile.providerDetails.mainProfession}
              initials={`${profile.firstName.charAt(0)}${profile.lastName.charAt(0)}`.toUpperCase()}
              height={120}
            />
            <Text style={styles.adPreviewName}>
              {profile.firstName} {profile.lastName}
            </Text>
            <Text style={styles.adPreviewProfession}>
              {profile.providerDetails.mainProfession}
            </Text>
          </View>

          <Pressable
            onPress={() => setPromoPaymentNotice(true)}
            style={styles.buyPromoBtn}
            accessibilityRole="button"
          >
            <Text style={styles.buyPromoBtnText}>Acheter une mise en avant</Text>
          </Pressable>

          {promoPaymentNotice ? (
            <View style={styles.savedBanner}>
              <Ionicons
                name="information-circle-outline"
                size={20}
                color={SUNGA_COLORS.orangePrimary}
              />
              <Text style={styles.savedBannerText}>
                Le paiement pour activer une mise en avant sera disponible dans une
                prochaine version de SUNGA. Aucun paiement n&apos;est simulé ici.
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Centre SUNGA ONE (S1) */}
      {isProvider ? (
        <View style={styles.s1Card}>
          <View style={styles.s1Top}>
            <S1Logo size="md" variant="icon" />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={styles.s1CardTitle}>SUNGA ONE</Text>
                <View style={styles.s1Pill}>
                  <Text style={styles.s1PillText}>S1</Text>
                </View>
              </View>
              <Text style={styles.s1CardDesc}>
                Centre des avantages payants, promotions, vérifications et paiements
              </Text>
            </View>
          </View>
          <Pressable
            onPress={() => setShowS1Center(true)}
            style={styles.openS1Btn}
            accessibilityRole="button"
          >
            <Text style={styles.openS1BtnText}>Accéder au Centre S1</Text>
            <Ionicons name="arrow-forward" size={16} color={SUNGA_COLORS.white} />
          </Pressable>
        </View>
      ) : null}

      <S1CenterScreen
        visible={showS1Center}
        profile={profile}
        onClose={() => setShowS1Center(false)}
        onUpdateProfile={onUpdateProfile}
      />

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
                <Ionicons name="close" size={24} color={SUNGA_COLORS.black} />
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
    paddingTop: 16,
    paddingBottom: 28,
  },
  savedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.orangePrimary,
    backgroundColor: SUNGA_SURFACES.infoSurface,
    padding: 14,
    marginBottom: 16,
  },
  savedBannerText: {
    flex: 1,
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 15,
    lineHeight: 21,
    color: SUNGA_COLORS.black,
  },
  sectionCard: {
    backgroundColor: SUNGA_COLORS.cardBg,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    padding: 18,
    marginBottom: 16,
  },
  providerHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 6,
  },
  sectionTitle: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 19,
    color: SUNGA_COLORS.black,
    marginBottom: 8,
  },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: SUNGA_SURFACES.infoSurface,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.orangePrimary,
    marginBottom: 8,
  },
  verifiedText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 14,
    color: SUNGA_COLORS.black,
  },
  infoRow: {
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: SUNGA_COLORS.divider,
  },
  infoRowLast: {
    borderBottomWidth: 0,
    paddingBottom: 2,
  },
  infoLabel: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 15,
    color: SUNGA_SURFACES.textMuted,
  },
  infoValue: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 16,
    lineHeight: 22,
    color: SUNGA_COLORS.black,
    marginTop: 3,
  },
  logoutBtn: {
    marginTop: 14,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.cardBg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  logoutText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    color: SUNGA_COLORS.black,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: SUNGA_SURFACES.modalBackdrop,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: SUNGA_COLORS.white,
    borderTopWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    borderRadius: 24,
    padding: 20,
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalTitle: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 20,
    color: SUNGA_COLORS.black,
  },
  closeBtn: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: SUNGA_COLORS.lightGray,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  visibilityCard: {
    backgroundColor: SUNGA_SURFACES.infoSurface,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.orangePrimary,
    padding: 18,
    marginBottom: 16,
  },
  promoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 8,
    backgroundColor: SUNGA_COLORS.orangePrimary,
    paddingHorizontal: 9,
    paddingVertical: 4,
    marginBottom: 8,
  },
  promoBadgeText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 12,
    color: SUNGA_COLORS.white,
  },
  previewLabel: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 14,
    color: SUNGA_COLORS.black,
    marginTop: 12,
    marginBottom: 8,
  },
  adPreviewCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.white,
    padding: 12,
    marginBottom: 14,
  },
  adPreviewName: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 16,
    color: SUNGA_COLORS.black,
    marginTop: 10,
  },
  adPreviewProfession: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 14,
    color: SUNGA_COLORS.orangePrimary,
    marginTop: 2,
  },
  buyPromoBtn: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: SUNGA_COLORS.orangePrimary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  buyPromoBtnText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    color: SUNGA_COLORS.white,
  },
  s1Card: {
    backgroundColor: '#05091F',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.orangePrimary,
    padding: 18,
    marginBottom: 16,
    gap: 14,
  },
  s1Top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  s1CardTitle: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 17,
    color: SUNGA_COLORS.white,
  },
  s1Pill: {
    backgroundColor: SUNGA_COLORS.orangePrimary,
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  s1PillText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 10,
    color: SUNGA_COLORS.white,
  },
  s1CardDesc: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 12,
    color: '#D9D9D9',
    marginTop: 2,
    lineHeight: 16,
  },
  openS1Btn: {
    backgroundColor: SUNGA_COLORS.orangePrimary,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  openS1BtnText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 14,
    color: SUNGA_COLORS.white,
  },
});
