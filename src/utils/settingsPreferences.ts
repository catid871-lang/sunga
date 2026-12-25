import { AsyncStorage } from './asyncStorage';

export type AppThemeMode = 'light' | 'dark' | 'system';

export interface NotificationPreferences {
  // A. Messages
  newMessages: boolean;
  messageSounds: boolean;
  vibrations: boolean;

  // B. Missions
  newMissionRequests: boolean;
  newMissionProposals: boolean;
  missionAcceptance: boolean;
  missionStatusChanges: boolean;
  missionEndConfirmations: boolean;

  // C. Compte
  profileVerification: boolean;
  importantChanges: boolean;
  accountSecurityAlerts: boolean;

  // D. SUNGA ONE
  promotions: boolean;
  promoExpiration: boolean;
  s1Deals: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  newMessages: true,
  messageSounds: true,
  vibrations: true,
  newMissionRequests: true,
  newMissionProposals: true,
  missionAcceptance: true,
  missionStatusChanges: true,
  missionEndConfirmations: true,
  profileVerification: true,
  importantChanges: true,
  accountSecurityAlerts: true,
  promotions: true,
  promoExpiration: true,
  s1Deals: true,
};

export type ProblemCategory =
  | 'bug_technique'
  | 'probleme_connexion'
  | 'probleme_messagerie'
  | 'probleme_prestataire'
  | 'probleme_paiement'
  | 'probleme_securite'
  | 'autre';

export interface ProblemReportItem {
  id: string;
  category: ProblemCategory;
  categoryLabel: string;
  title: string;
  description: string;
  attachmentName?: string;
  replyEmail?: string;
  createdAt: string;
  status: 'local_draft' | 'local_recorded';
}

export interface SupportTicketItem {
  id: string;
  subject: string;
  description: string;
  category: string;
  attachmentName?: string;
  createdAt: string;
  status: 'local_recorded';
}

const STORAGE_KEYS = {
  LANGUAGE: '@sunga_pref_language',
  THEME: '@sunga_pref_theme',
  NOTIFICATIONS: '@sunga_pref_notifications',
  REPORTS: '@sunga_local_reports',
  SUPPORT_TICKETS: '@sunga_local_support_tickets',
};

export async function loadSavedLanguageRaw(): Promise<string | null> {
  const saved = await AsyncStorage.getItem(STORAGE_KEYS.LANGUAGE);
  return saved && saved.trim().length > 0 ? saved.trim() : null;
}

export async function loadSavedLanguage(): Promise<string> {
  const saved = await loadSavedLanguageRaw();
  return saved || 'fr';
}

export async function saveLanguage(langCode: string): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEYS.LANGUAGE, langCode);
}

export async function loadSavedTheme(): Promise<AppThemeMode> {
  const saved = (await AsyncStorage.getItem(STORAGE_KEYS.THEME)) as AppThemeMode | null;
  if (saved === 'light' || saved === 'dark' || saved === 'system') {
    return saved;
  }
  return 'system';
}

export async function saveTheme(theme: AppThemeMode): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEYS.THEME, theme);
}

export async function loadSavedNotificationPreferences(): Promise<NotificationPreferences> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.NOTIFICATIONS);
    if (!raw) return DEFAULT_NOTIFICATION_PREFERENCES;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_NOTIFICATION_PREFERENCES, ...parsed };
  } catch {
    return DEFAULT_NOTIFICATION_PREFERENCES;
  }
}

export async function saveNotificationPreferences(
  prefs: NotificationPreferences,
): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify(prefs));
}

export async function loadSavedProblemReports(): Promise<readonly ProblemReportItem[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.REPORTS);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export async function saveProblemReport(report: ProblemReportItem): Promise<void> {
  const existing = await loadSavedProblemReports();
  const next = [report, ...existing];
  await AsyncStorage.setItem(STORAGE_KEYS.REPORTS, JSON.stringify(next));
}

export async function loadSavedSupportTickets(): Promise<readonly SupportTicketItem[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.SUPPORT_TICKETS);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export async function saveSupportTicket(ticket: SupportTicketItem): Promise<void> {
  const existing = await loadSavedSupportTickets();
  const next = [ticket, ...existing];
  await AsyncStorage.setItem(STORAGE_KEYS.SUPPORT_TICKETS, JSON.stringify(next));
}
