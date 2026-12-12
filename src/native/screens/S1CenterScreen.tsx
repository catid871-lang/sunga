import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  INITIAL_S1_SERVICES,
  INITIAL_S1_TRANSACTIONS,
  S1AutoReplyDetails,
  S1ServiceItem,
  S1TransactionItem,
  S1VerificationDetails,
} from '../../data/sungaOneData';
import { UserProfileState } from '../../data/sungaMockData';
import { S1Badge } from '../components/S1Badge';
import { S1Logo } from '../components/S1Logo';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS } from '../theme/typography';

interface S1CenterScreenProps {
  visible: boolean;
  profile: UserProfileState;
  onClose: () => void;
  onUpdateProfile: (next: UserProfileState) => void;
}

export const S1CenterScreen: React.FC<S1CenterScreenProps> = ({
  visible,
  profile,
  onClose,
  onUpdateProfile,
}) => {
  const [activeTab, setActiveTab] = useState<'services' | 'promos' | 'verification' | 'autoreply' | 'payments'>('services');
  const [services] = useState<readonly S1ServiceItem[]>(INITIAL_S1_SERVICES);
  const [transactions] = useState<readonly S1TransactionItem[]>(INITIAL_S1_TRANSACTIONS);
  const [verification, setVerification] = useState<S1VerificationDetails>({
    status: profile.providerDetails.isVerifiedDemo ? 'approved' : 'pending',
    submittedDate: '01 Déc 2026',
    documentLabel: 'Carte d’identité & Diplôme pro (démo)',
  });
  const [autoReply, setAutoReply] = useState<S1AutoReplyDetails>({
    enabled: true,
    message: 'Bonjour ! Je suis en intervention sur un chantier à Kinshasa. Je vous réponds dès que possible.',
    startTime: '18:00',
    endTime: '07:30',
  });
  const [notice, setNotice] = useState<string | null>(null);

  const handleTogglePromo = () => {
    const nextStatus = profile.providerDetails.promotionStatus === 'active' ? 'expired' : 'active';
    const nextProfile: UserProfileState = {
      ...profile,
      providerDetails: {
        ...profile.providerDetails,
        promotionStatus: nextStatus,
        promotionStartDate: nextStatus === 'active' ? '2026-12-01' : profile.providerDetails.promotionStartDate,
        promotionEndDate: nextStatus === 'active' ? '2026-12-31' : profile.providerDetails.promotionEndDate,
      },
    };
    onUpdateProfile(nextProfile);
    setNotice(
      nextStatus === 'active'
        ? 'Promotion À LA UNE activée avec succès ! (Démo locale)'
        : 'Promotion mise en pause / expirée.',
    );
  };

  const handleRequestVerification = () => {
    setVerification((prev) => ({
      ...prev,
      status: 'in_progress',
      submittedDate: 'Aujourd’hui',
    }));
    setNotice('Demande de vérification transmise à l’administration (démo).');
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          {/* En-tête officiel SUNGA ONE */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <S1Logo size="md" variant="icon" />
              <View>
                <View style={styles.badgeRow}>
                  <Text style={styles.headerTitle}>SUNGA ONE</Text>
                  <View style={styles.s1Pill}>
                    <Text style={styles.s1PillText}>S1</Text>
                  </View>
                </View>
                <Text style={styles.headerSubtitle}>Centre officiel des services payants & promotions</Text>
              </View>
            </View>

            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityRole="button">
              <Ionicons name="close" size={22} color={SUNGA_COLORS.white} />
            </Pressable>
          </View>

          {/* Navigation par onglets S1 */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabsContainer}
          >
            {[
              { id: 'services', label: 'Services S1', icon: 'sparkles' },
              { id: 'promos', label: 'Mise en avant', icon: 'star' },
              { id: 'verification', label: 'Vérification', icon: 'shield-checkmark' },
              { id: 'autoreply', label: 'Réponse Auto', icon: 'chatbubbles' },
              { id: 'payments', label: 'Mes paiements S1', icon: 'card' },
            ].map((tab) => {
              const active = activeTab === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => setActiveTab(tab.id as any)}
                  style={[styles.tabBtn, active && styles.tabBtnActive]}
                >
                  <Ionicons
                    name={tab.icon as any}
                    size={15}
                    color={active ? SUNGA_COLORS.white : SUNGA_COLORS.black}
                  />
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Bannière de notification locale */}
          {notice ? (
            <View style={styles.noticeBanner}>
              <Ionicons name="checkmark-circle" size={18} color={SUNGA_COLORS.orangePrimary} />
              <Text style={styles.noticeText}>{notice}</Text>
            </View>
          ) : null}

          {/* Contenu de l'onglet actif */}
          <ScrollView contentContainerStyle={styles.bodyScroll} showsVerticalScrollIndicator={false}>
            {activeTab === 'services' && (
              <View style={styles.tabContent}>
                <View style={styles.introBox}>
                  <Text style={styles.introTitle}>L&apos;écosystème SUNGA ONE (S1)</Text>
                  <Text style={styles.introDesc}>
                    Plateforme commerciale dédiée aux prestataires de Kinshasa : visibilité boostée, vérification de conformité, automatisation et historique unifié.
                  </Text>
                </View>

                {services.map((svc) => (
                  <View key={svc.id} style={styles.serviceCard}>
                    <View style={styles.serviceHead}>
                      <Text style={styles.serviceName}>{svc.name}</Text>
                      <View style={[styles.statusBadge, svc.isActive && styles.statusBadgeActive]}>
                        <Text style={[styles.statusText, svc.isActive && styles.statusTextActive]}>
                          {svc.isActive ? 'Actif' : 'Disponible'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.serviceDesc}>{svc.description}</Text>
                    <View style={styles.serviceFooter}>
                      <Text style={styles.servicePrice}>{svc.priceLabel}</Text>
                      <Pressable
                        onPress={() => {
                          if (svc.category === 'promotion') setActiveTab('promos');
                          else if (svc.category === 'verification') setActiveTab('verification');
                          else if (svc.category === 'autoreply') setActiveTab('autoreply');
                          else setNotice(`Service "${svc.name}" sélectionné.`);
                        }}
                        style={styles.actionBtn}
                      >
                        <Text style={styles.actionBtnText}>Gérer</Text>
                        <Ionicons name="chevron-forward" size={14} color={SUNGA_COLORS.white} />
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {activeTab === 'promos' && (
              <View style={styles.tabContent}>
                <View style={styles.sectionCard}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionHeading}>Mise en avant À LA UNE</Text>
                    <S1Badge size="sm" />
                  </View>
                  <Text style={styles.sectionIntro}>
                    Diffusez vos photos et vidéos au sommet de la vitrine de découverte SUNGA.
                  </Text>

                  <View style={styles.infoBox}>
                    <Text style={styles.infoLabel}>Statut actuel</Text>
                    <Text style={styles.infoValue}>
                      {profile.providerDetails.promotionStatus === 'active'
                        ? 'Active — Visible dans À LA UNE'
                        : 'Inactive ou Expirée'}
                    </Text>

                    <Text style={styles.infoLabel}>Période</Text>
                    <Text style={styles.infoValue}>
                      {profile.providerDetails.promotionStartDate || '—'} au{' '}
                      {profile.providerDetails.promotionEndDate || '—'}
                    </Text>

                    <Text style={styles.infoLabel}>Tarif indicatif</Text>
                    <Text style={styles.infoPrice}>15 000 FC / 30 jours</Text>
                  </View>

                  <Pressable onPress={handleTogglePromo} style={styles.primaryActionBtn}>
                    <Text style={styles.primaryActionBtnText}>
                      {profile.providerDetails.promotionStatus === 'active'
                        ? 'Suspendre la promotion'
                        : 'Activer la mise en avant (15 000 FC)'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {activeTab === 'verification' && (
              <View style={styles.tabContent}>
                <View style={styles.sectionCard}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionHeading}>Vérification Professionnelle S1</Text>
                    <View style={styles.verifiedTag}>
                      <Ionicons name="shield-checkmark" size={14} color={SUNGA_COLORS.orangePrimary} />
                      <Text style={styles.verifiedTagText}>
                        {verification.status === 'approved' ? 'Approuvé' : 'En examen'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.sectionIntro}>
                    Obtenez le badge officiel après contrôle de vos pièces d&apos;identité et qualifications professionnelles par SUNGA.
                  </Text>

                  <View style={styles.infoBox}>
                    <Text style={styles.infoLabel}>Statut du dossier</Text>
                    <Text style={styles.infoValue}>
                      {verification.status === 'approved'
                        ? 'Dossier approuvé par l’administration'
                        : 'En cours de validation'}
                    </Text>

                    <Text style={styles.infoLabel}>Pièces fournies</Text>
                    <Text style={styles.infoValue}>{verification.documentLabel}</Text>

                    <Text style={styles.infoLabel}>Frais de dossier</Text>
                    <Text style={styles.infoPrice}>10 000 FC (Frais de traitement)</Text>
                  </View>

                  <Pressable onPress={handleRequestVerification} style={styles.primaryActionBtn}>
                    <Text style={styles.primaryActionBtnText}>
                      Soumettre / Mettre à jour les justificatifs
                    </Text>
                  </Pressable>

                  <Text style={styles.warningFootnote}>
                    Règle stricte : Le paiement des frais de dossier n&apos;attribue jamais automatiquement le badge vérifié sans examen rigoureux de conformité.
                  </Text>
                </View>
              </View>
            )}

            {activeTab === 'autoreply' && (
              <View style={styles.tabContent}>
                <View style={styles.sectionCard}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionHeading}>Réponse Automatique (Absence)</Text>
                    <Switch
                      value={autoReply.enabled}
                      onValueChange={(val) => setAutoReply((p) => ({ ...p, enabled: val }))}
                      trackColor={{ false: SUNGA_COLORS.border, true: SUNGA_COLORS.orangePrimary }}
                    />
                  </View>
                  <Text style={styles.sectionIntro}>
                    Répondez automatiquement à vos clients lorsque vous êtes en cours d&apos;intervention sur un chantier ou en repos.
                  </Text>

                  <Text style={styles.inputLabel}>Message d&apos;absence personnalisé</Text>
                  <TextInput
                    multiline
                    numberOfLines={3}
                    value={autoReply.message}
                    onChangeText={(text) => setAutoReply((p) => ({ ...p, message: text }))}
                    style={styles.textArea}
                  />

                  <View style={styles.timeRow}>
                    <View style={styles.timeCol}>
                      <Text style={styles.inputLabel}>Début d&apos;absence</Text>
                      <TextInput
                        value={autoReply.startTime}
                        onChangeText={(t) => setAutoReply((p) => ({ ...p, startTime: t }))}
                        style={styles.textInput}
                      />
                    </View>
                    <View style={styles.timeCol}>
                      <Text style={styles.inputLabel}>Fin d&apos;absence</Text>
                      <TextInput
                        value={autoReply.endTime}
                        onChangeText={(t) => setAutoReply((p) => ({ ...p, endTime: t }))}
                        style={styles.textInput}
                      />
                    </View>
                  </View>

                  <Pressable
                    onPress={() => setNotice('Paramètres de réponse enregistrés.')}
                    style={styles.primaryActionBtn}
                  >
                    <Text style={styles.primaryActionBtnText}>Enregistrer la réponse auto</Text>
                  </Pressable>
                </View>
              </View>
            )}

            {activeTab === 'payments' && (
              <View style={styles.tabContent}>
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionHeading}>Mes paiements S1</Text>
                  <Text style={styles.sectionIntro}>
                    Historique de vos règlements de services et promotions de démonstration.
                  </Text>

                  {transactions.map((tx) => (
                    <View key={tx.id} style={styles.txItem}>
                      <View style={styles.txTop}>
                        <Text style={styles.txRef}>{tx.reference}</Text>
                        <Text style={styles.txAmount}>{tx.amountFc.toLocaleString('fr-FR')} FC</Text>
                      </View>
                      <Text style={styles.txService}>{tx.serviceName}</Text>
                      <View style={styles.txBottom}>
                        <Text style={styles.txDate}>{tx.dateLabel}</Text>
                        <Text style={styles.txStatus}>{tx.statusLabel}</Text>
                      </View>
                    </View>
                  ))}

                  <Text style={styles.warningFootnote}>
                    Note : Démonstration locale sans passerelle bancaire active. Aucun fonds financier n&apos;est prélevé.
                  </Text>
                </View>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: SUNGA_COLORS.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
    minHeight: '65%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#05091F',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerTitle: {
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
  headerSubtitle: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 12,
    color: '#D9D9D9',
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsContainer: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    backgroundColor: SUNGA_COLORS.lightGray,
    borderBottomWidth: 1,
    borderBottomColor: SUNGA_COLORS.border,
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: SUNGA_COLORS.white,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
  },
  tabBtnActive: {
    backgroundColor: SUNGA_COLORS.orangePrimary,
    borderColor: SUNGA_COLORS.orangePrimary,
  },
  tabText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 13,
    color: SUNGA_COLORS.black,
  },
  tabTextActive: {
    color: SUNGA_COLORS.white,
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: SUNGA_SURFACES.infoSurface,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: SUNGA_COLORS.orangePrimary,
  },
  noticeText: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 13,
    color: SUNGA_COLORS.black,
    flex: 1,
  },
  bodyScroll: {
    padding: 16,
    paddingBottom: 32,
  },
  tabContent: {
    gap: 12,
  },
  introBox: {
    backgroundColor: SUNGA_SURFACES.infoSurface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.orangePrimary,
    padding: 12,
  },
  introTitle: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 14,
    color: SUNGA_COLORS.black,
  },
  introDesc: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 12,
    color: '#4D4D4D',
    marginTop: 4,
    lineHeight: 18,
  },
  serviceCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.white,
    padding: 12,
  },
  serviceHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  serviceName: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    color: SUNGA_COLORS.black,
  },
  statusBadge: {
    borderRadius: 6,
    backgroundColor: SUNGA_COLORS.lightGray,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusBadgeActive: {
    backgroundColor: SUNGA_SURFACES.infoSurface,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.orangePrimary,
  },
  statusText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 11,
    color: '#737373',
  },
  statusTextActive: {
    color: SUNGA_COLORS.orangePrimary,
  },
  serviceDesc: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    color: '#4D4D4D',
    marginTop: 6,
    lineHeight: 18,
  },
  serviceFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: SUNGA_COLORS.divider,
    paddingTop: 10,
    marginTop: 10,
  },
  servicePrice: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 13,
    color: SUNGA_COLORS.orangePrimary,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: SUNGA_COLORS.black,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  actionBtnText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 12,
    color: SUNGA_COLORS.white,
  },
  sectionCard: {
    backgroundColor: SUNGA_COLORS.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
    padding: 14,
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionHeading: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 16,
    color: SUNGA_COLORS.black,
  },
  sectionIntro: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    color: '#4D4D4D',
    lineHeight: 18,
  },
  infoBox: {
    backgroundColor: SUNGA_COLORS.lightGray,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  infoLabel: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 12,
    color: '#737373',
  },
  infoValue: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 13,
    color: SUNGA_COLORS.black,
    marginBottom: 4,
  },
  infoPrice: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 14,
    color: SUNGA_COLORS.orangePrimary,
  },
  primaryActionBtn: {
    backgroundColor: SUNGA_COLORS.orangePrimary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryActionBtnText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 14,
    color: SUNGA_COLORS.white,
  },
  verifiedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: SUNGA_SURFACES.infoSurface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.orangePrimary,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  verifiedTagText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 12,
    color: SUNGA_COLORS.orangePrimary,
  },
  warningFootnote: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 11,
    color: '#737373',
    lineHeight: 15,
  },
  inputLabel: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 13,
    color: SUNGA_COLORS.black,
  },
  textArea: {
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
    borderRadius: 10,
    padding: 10,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    color: SUNGA_COLORS.black,
  },
  timeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  timeCol: {
    flex: 1,
    gap: 4,
  },
  textInput: {
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
    borderRadius: 10,
    padding: 8,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    color: SUNGA_COLORS.black,
  },
  txItem: {
    borderBottomWidth: 1,
    borderBottomColor: SUNGA_COLORS.divider,
    paddingVertical: 10,
    gap: 2,
  },
  txTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  txRef: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 12,
    color: SUNGA_COLORS.black,
  },
  txAmount: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 13,
    color: SUNGA_COLORS.orangePrimary,
  },
  txService: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 13,
    color: SUNGA_COLORS.black,
  },
  txBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  txDate: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 11,
    color: '#737373',
  },
  txStatus: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 11,
    color: '#10B981',
  },
});
