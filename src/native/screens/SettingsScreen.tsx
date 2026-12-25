import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SUNGA_LANGUAGES, useSungaI18n } from '../../i18n';
import { useSungaTheme } from '../../theme/ThemeContext';
import {
  AppThemeMode,
  DEFAULT_NOTIFICATION_PREFERENCES,
  loadSavedNotificationPreferences,
  NotificationPreferences,
  ProblemCategory,
  ProblemReportItem,
  saveNotificationPreferences,
  saveProblemReport,
  saveSupportTicket,
} from '../../utils/settingsPreferences';
import { SUNGA_COLORS, SUNGA_SURFACES } from '../theme/colors';
import { SUNGA_FONTS } from '../theme/typography';

type RubricId =
  | 'notifications'
  | 'appearance'
  | 'language'
  | 'report'
  | 'about'
  | 'support';

interface SettingsScreenProps {
  onBackToLogin?: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ onBackToLogin }) => {
  const { t, language, setLanguage, meta } = useSungaI18n();
  const { themeMode, setThemeMode, isDark } = useSungaTheme();
  const [activeRubric, setActiveRubric] = useState<RubricId | null>(null);

  // Notifications state
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFERENCES,
  );
  const [notifNotice, setNotifNotice] = useState<string | null>(null);

  // Report state
  const [reportCategory, setReportCategory] = useState<ProblemCategory>('bug_technique');
  const [reportTitle, setReportTitle] = useState('');
  const [reportDesc, setReportDesc] = useState('');
  const [reportNotice, setReportNotice] = useState<string | null>(null);

  // Language search
  const [langSearch, setLangSearch] = useState('');

  // Support state
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportNotice, setSupportNotice] = useState<string | null>(null);

  React.useEffect(() => {
    loadSavedNotificationPreferences().then(setNotifPrefs);
  }, []);

  const handleUpdateNotif = async (key: keyof NotificationPreferences, value: boolean) => {
    const next = { ...notifPrefs, [key]: value };
    setNotifPrefs(next);
    await saveNotificationPreferences(next);
  };

  const handleReportSubmit = async () => {
    if (reportTitle.trim().length < 3 || reportDesc.trim().length < 8) {
      setReportNotice(t.ui.reportDescMinError);
      return;
    }
    const item: ProblemReportItem = {
      id: `rep-${Date.now()}`,
      category: reportCategory,
      categoryLabel: reportCategory,
      title: reportTitle.trim(),
      description: reportDesc.trim(),
      createdAt: t.ui.today,
      status: 'local_recorded',
    };
    await saveProblemReport(item);
    setReportTitle('');
    setReportDesc('');
    setReportNotice(t.report.successNotice);
  };

  const handleSupportSubmit = async () => {
    if (!supportSubject.trim() || !supportMessage.trim()) {
      setSupportNotice(t.ui.supportMissingError);
      return;
    }
    await saveSupportTicket({
      id: `ticket-${Date.now()}`,
      subject: supportSubject.trim(),
      description: supportMessage.trim(),
      category: t.support.title,
      createdAt: t.ui.today,
      status: 'local_recorded',
    });
    setSupportSubject('');
    setSupportMessage('');
    setSupportNotice(t.ui.supportSavedNotice);
  };

  const filteredLanguages = SUNGA_LANGUAGES.filter(
    (l) =>
      l.nativeName.toLowerCase().includes(langSearch.toLowerCase()) ||
      l.frenchName.toLowerCase().includes(langSearch.toLowerCase()),
  );

  if (activeRubric) {
    return (
      <View style={styles.container}>
        <View style={styles.subHeader}>
          <Pressable onPress={() => setActiveRubric(null)} style={styles.backButton}>
            <Ionicons name="arrow-back" size={20} color={SUNGA_COLORS.black} />
            <Text style={styles.backButtonText}>{t.common.back}</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {activeRubric === 'notifications' && (
            <View style={styles.subContent}>
              <Text style={styles.subTitle}>{t.notifications.title}</Text>
              <Text style={styles.subDesc}>{t.notifications.subtitle}</Text>

              {notifNotice ? (
                <View style={styles.noticeBox}>
                  <Text style={styles.noticeText}>{notifNotice}</Text>
                </View>
              ) : null}

              <View style={styles.groupCard}>
                <Text style={styles.groupHeading}>{t.notifications.messagesGroup}</Text>
                <SwitchRow
                  label={t.notifications.newMessages}
                  value={notifPrefs.newMessages}
                  onValueChange={(val) => handleUpdateNotif('newMessages', val)}
                />
                <SwitchRow
                  label={t.notifications.messageSounds}
                  value={notifPrefs.messageSounds}
                  onValueChange={(val) => handleUpdateNotif('messageSounds', val)}
                />
                <SwitchRow
                  label={t.notifications.vibrations}
                  value={notifPrefs.vibrations}
                  onValueChange={(val) => handleUpdateNotif('vibrations', val)}
                  isLast
                />
              </View>

              <View style={styles.groupCard}>
                <Text style={styles.groupHeading}>{t.notifications.missionsGroup}</Text>
                <SwitchRow
                  label={t.notifications.newMissionRequests}
                  value={notifPrefs.newMissionRequests}
                  onValueChange={(val) => handleUpdateNotif('newMissionRequests', val)}
                />
                <SwitchRow
                  label={t.notifications.newMissionProposals}
                  value={notifPrefs.newMissionProposals}
                  onValueChange={(val) => handleUpdateNotif('newMissionProposals', val)}
                />
                <SwitchRow
                  label={t.notifications.missionAcceptance}
                  value={notifPrefs.missionAcceptance}
                  onValueChange={(val) => handleUpdateNotif('missionAcceptance', val)}
                />
                <SwitchRow
                  label={t.notifications.missionStatusChanges}
                  value={notifPrefs.missionStatusChanges}
                  onValueChange={(val) => handleUpdateNotif('missionStatusChanges', val)}
                  isLast
                />
              </View>

              <View style={styles.groupCard}>
                <Text style={styles.groupHeading}>{t.notifications.accountGroup}</Text>
                <SwitchRow
                  label={t.notifications.profileVerification}
                  value={notifPrefs.profileVerification}
                  onValueChange={(val) => handleUpdateNotif('profileVerification', val)}
                />
                <SwitchRow
                  label={t.notifications.accountSecurityAlerts}
                  value={notifPrefs.accountSecurityAlerts}
                  onValueChange={(val) => handleUpdateNotif('accountSecurityAlerts', val)}
                  isLast
                />
              </View>
            </View>
          )}

          {activeRubric === 'appearance' && (
            <View style={styles.subContent}>
              <Text style={styles.subTitle}>{t.appearance.title}</Text>
              <Text style={styles.subDesc}>{t.appearance.subtitle}</Text>

              {[
                { id: 'light', label: t.appearance.lightMode, desc: t.appearance.lightDesc, icon: 'sunny-outline' },
                { id: 'dark', label: t.appearance.darkMode, desc: t.appearance.darkDesc, icon: 'moon-outline' },
                { id: 'system', label: t.appearance.systemMode, desc: t.appearance.systemDesc, icon: 'phone-portrait-outline' },
              ].map((m) => {
                const isSelected = themeMode === m.id;
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => setThemeMode(m.id as AppThemeMode)}
                    style={[styles.themeOptionCard, isSelected && styles.themeOptionCardSelected]}
                  >
                    <View style={styles.themeRow}>
                      <Ionicons
                        name={m.icon as any}
                        size={22}
                        color={isSelected ? SUNGA_COLORS.orangePrimary : SUNGA_COLORS.black}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.themeLabel}>{m.label}</Text>
                        <Text style={styles.themeDesc}>{m.desc}</Text>
                      </View>
                      {isSelected ? (
                        <Ionicons name="checkmark-circle" size={20} color={SUNGA_COLORS.orangePrimary} />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}

          {activeRubric === 'language' && (
            <View style={styles.subContent}>
              <Text style={styles.subTitle}>{t.languageScreen.title}</Text>
              <Text style={styles.subDesc}>{t.languageScreen.subtitle}</Text>

              <TextInput
                value={langSearch}
                onChangeText={setLangSearch}
                placeholder={t.languageScreen.searchPlaceholder}
                style={styles.searchInput}
              />

              <View style={styles.langListCard}>
                {filteredLanguages.length === 0 ? (
                  <Text style={{ padding: 16, textAlign: 'center', color: '#737373' }}>
                    {t.ui.noLanguageFound}
                  </Text>
                ) : (
                  filteredLanguages.map((l, idx) => {
                    const isSelected = language === l.code;
                    return (
                      <Pressable
                        key={l.code}
                        onPress={() => setLanguage(l.code)}
                        style={[
                          styles.langRow,
                          idx < filteredLanguages.length - 1 && styles.rowBorder,
                          isSelected && styles.langRowSelected,
                        ]}
                      >
                        <View>
                          <Text style={styles.langNative}>{l.nativeName}</Text>
                          <Text style={styles.langFrench}>{l.frenchName} ({l.code})</Text>
                        </View>
                        {isSelected ? (
                          <Ionicons name="checkmark-circle" size={20} color={SUNGA_COLORS.orangePrimary} />
                        ) : null}
                      </Pressable>
                    );
                  })
                )}
              </View>
            </View>
          )}

          {activeRubric === 'report' && (
            <View style={styles.subContent}>
              <Text style={styles.subTitle}>{t.report.title}</Text>
              <Text style={styles.subDesc}>{t.report.subtitle}</Text>

              {reportNotice ? (
                <View style={styles.noticeBox}>
                  <Text style={styles.noticeText}>{reportNotice}</Text>
                </View>
              ) : null}

              <View style={styles.groupCard}>
                <Text style={styles.inputLabel}>{t.report.titleInputLabel}</Text>
                <TextInput
                  value={reportTitle}
                  onChangeText={setReportTitle}
                  placeholder={t.ui.reportTitlePlaceholder}
                  style={styles.textInput}
                />

                <Text style={[styles.inputLabel, { marginTop: 12 }]}>{t.report.descInputLabel}</Text>
                <TextInput
                  multiline
                  numberOfLines={4}
                  value={reportDesc}
                  onChangeText={setReportDesc}
                  placeholder={t.ui.reportDescPlaceholder}
                  style={styles.textArea}
                />

                <Pressable onPress={handleReportSubmit} style={styles.primaryBtn}>
                  <Text style={styles.primaryBtnText}>{t.report.submitButton}</Text>
                </Pressable>

                <Text style={styles.disclaimerText}>{t.report.localDisclaimer}</Text>
              </View>
            </View>
          )}

          {activeRubric === 'about' && (
            <View style={styles.subContent}>
              <Text style={styles.subTitle}>{t.about.title}</Text>
              <Text style={styles.subDesc}>{t.about.subtitle}</Text>

              <View style={styles.groupCard}>
                <Text style={styles.aboutVersion}>SUNGA Mobile RDC · v1.2.0 (Build 2026.12)</Text>
                <Text style={styles.aboutMission}>{t.about.missionContent}</Text>
                <Text style={styles.aboutCopyright}>{t.about.copyrightNotice}</Text>
              </View>
            </View>
          )}

          {activeRubric === 'support' && (
            <View style={styles.subContent}>
              <Text style={styles.subTitle}>{t.support.title}</Text>
              <Text style={styles.subDesc}>{t.support.subtitle}</Text>

              {supportNotice ? (
                <View style={styles.noticeBox}>
                  <Text style={styles.noticeText}>{supportNotice}</Text>
                </View>
              ) : null}

              <View style={styles.groupCard}>
                <Text style={styles.inputLabel}>{t.support.subjectLabel}</Text>
                <TextInput
                  value={supportSubject}
                  onChangeText={setSupportSubject}
                  placeholder={t.ui.supportSubjectPlaceholder}
                  style={styles.textInput}
                />

                <Text style={[styles.inputLabel, { marginTop: 12 }]}>{t.support.messageLabel}</Text>
                <TextInput
                  multiline
                  numberOfLines={3}
                  value={supportMessage}
                  onChangeText={setSupportMessage}
                  placeholder={t.ui.supportMessagePlaceholder}
                  style={styles.textArea}
                />

                <Pressable onPress={handleSupportSubmit} style={styles.primaryBtn}>
                  <Text style={styles.primaryBtnText}>{t.support.sendButton}</Text>
                </Pressable>
              </View>
            </View>
          )}
        </ScrollView>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <View style={styles.headerBox}>
        <View style={styles.headerIconBox}>
          <Ionicons name="settings" size={24} color={SUNGA_COLORS.orangePrimary} />
        </View>
        <Text style={styles.headerTitle}>{t.settings.title}</Text>
        <Text style={styles.headerSubtitle}>{t.settings.subtitle}</Text>
      </View>

      <View style={styles.rubricsCard}>
        {[
          { id: 'notifications', title: t.settings.notifications, desc: t.settings.notificationsDesc, icon: 'notifications-outline' },
          { id: 'appearance', title: t.settings.appearance, desc: t.settings.appearanceDesc, icon: 'color-palette-outline' },
          { id: 'language', title: t.settings.language, desc: `${meta.nativeName} (${meta.code.toUpperCase()})`, icon: 'globe-outline' },
          { id: 'report', title: t.settings.reportProblem, desc: t.settings.reportProblemDesc, icon: 'alert-circle-outline' },
          { id: 'about', title: t.settings.about, desc: 'v1.2.0 · Kinshasa RDC', icon: 'information-circle-outline' },
          { id: 'support', title: t.settings.customerService, desc: t.settings.customerServiceDesc, icon: 'help-buoy-outline' },
        ].map((rub, index, arr) => (
          <Pressable
            key={rub.id}
            onPress={() => setActiveRubric(rub.id as RubricId)}
            style={[styles.rubricRow, index < arr.length - 1 && styles.rowBorder]}
          >
            <View style={styles.rubricIconBox}>
              <Ionicons name={rub.icon as any} size={20} color={SUNGA_COLORS.orangePrimary} />
            </View>
            <View style={styles.rubricTextBox}>
              <Text style={styles.rubricTitle}>{rub.title}</Text>
              <Text style={styles.rubricDesc}>{rub.desc}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#737373" />
          </Pressable>
        ))}
      </View>

      {onBackToLogin ? (
        <Pressable onPress={onBackToLogin} style={styles.logoutBtn} accessibilityRole="button">
          <Ionicons name="log-out-outline" size={18} color={SUNGA_COLORS.black} />
          <Text style={styles.logoutBtnText}>{t.profile.logoutButton}</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
};

const SwitchRow: React.FC<{
  label: string;
  value: boolean;
  onValueChange: (val: boolean) => void;
  isLast?: boolean;
}> = ({ label, value, onValueChange, isLast }) => (
  <View style={[styles.switchRow, !isLast && styles.rowBorder]}>
    <Text style={styles.switchLabel}>{label}</Text>
    <Switch
      value={value}
      onValueChange={onValueChange}
      trackColor={{ false: SUNGA_COLORS.border, true: SUNGA_COLORS.orangePrimary }}
    />
  </View>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 32,
  },
  headerBox: {
    backgroundColor: SUNGA_COLORS.white,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    padding: 18,
    marginBottom: 16,
    alignItems: 'center',
    textAlign: 'center',
  },
  headerIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: SUNGA_SURFACES.infoSurface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  headerTitle: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 20,
    color: SUNGA_COLORS.black,
  },
  headerSubtitle: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    color: '#737373',
    marginTop: 4,
  },
  rubricsCard: {
    backgroundColor: SUNGA_COLORS.white,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    overflow: 'hidden',
    marginBottom: 16,
  },
  rubricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 12,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: SUNGA_COLORS.divider,
  },
  rubricIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: SUNGA_SURFACES.infoSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rubricTextBox: {
    flex: 1,
  },
  rubricTitle: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    color: SUNGA_COLORS.black,
  },
  rubricDesc: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 12,
    color: '#737373',
    marginTop: 2,
  },
  subHeader: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.white,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  backButtonText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    color: SUNGA_COLORS.black,
  },
  subContent: {
    gap: 12,
  },
  subTitle: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 18,
    color: SUNGA_COLORS.black,
  },
  subDesc: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    color: '#737373',
    marginBottom: 6,
  },
  groupCard: {
    backgroundColor: SUNGA_COLORS.white,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    padding: 14,
    gap: 8,
  },
  groupHeading: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 14,
    color: SUNGA_COLORS.orangePrimary,
    marginBottom: 4,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  switchLabel: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 14,
    color: SUNGA_COLORS.black,
    flex: 1,
    paddingRight: 10,
  },
  themeOptionCard: {
    backgroundColor: SUNGA_COLORS.white,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    padding: 14,
    marginBottom: 10,
  },
  themeOptionCardSelected: {
    borderColor: SUNGA_COLORS.orangePrimary,
    backgroundColor: SUNGA_SURFACES.infoSurface,
  },
  themeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  themeLabel: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    color: SUNGA_COLORS.black,
  },
  themeDesc: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 12,
    color: '#737373',
    marginTop: 2,
  },
  searchInput: {
    backgroundColor: SUNGA_COLORS.white,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 14,
    color: SUNGA_COLORS.black,
  },
  langListCard: {
    backgroundColor: SUNGA_COLORS.white,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    overflow: 'hidden',
  },
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
  },
  langRowSelected: {
    backgroundColor: SUNGA_SURFACES.infoSurface,
  },
  langNative: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 15,
    color: SUNGA_COLORS.black,
  },
  langFrench: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 12,
    color: '#737373',
  },
  inputLabel: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 13,
    color: SUNGA_COLORS.black,
  },
  textInput: {
    backgroundColor: SUNGA_COLORS.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    color: SUNGA_COLORS.black,
  },
  textArea: {
    backgroundColor: SUNGA_COLORS.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.border,
    padding: 10,
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    color: SUNGA_COLORS.black,
    textAlignVertical: 'top',
  },
  primaryBtn: {
    backgroundColor: SUNGA_COLORS.orangePrimary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  primaryBtnText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 14,
    color: SUNGA_COLORS.white,
  },
  disclaimerText: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 11,
    color: '#737373',
    textAlign: 'center',
    marginTop: 4,
  },
  aboutVersion: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 14,
    color: SUNGA_COLORS.orangePrimary,
  },
  aboutMission: {
    fontFamily: SUNGA_FONTS.regular,
    fontSize: 13,
    color: SUNGA_COLORS.black,
    lineHeight: 18,
  },
  aboutCopyright: {
    fontFamily: SUNGA_FONTS.medium,
    fontSize: 12,
    color: '#737373',
  },
  noticeBox: {
    backgroundColor: SUNGA_SURFACES.infoSurface,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: SUNGA_COLORS.orangePrimary,
  },
  noticeText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 12,
    color: SUNGA_COLORS.black,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: SUNGA_COLORS.border,
    backgroundColor: SUNGA_COLORS.white,
    paddingHorizontal: 16,
  },
  logoutBtnText: {
    fontFamily: SUNGA_FONTS.bold,
    fontSize: 14,
    color: SUNGA_COLORS.black,
  },
});
