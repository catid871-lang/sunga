import { AsyncStorage } from '../utils/asyncStorage';
import {
  DEMO_MISSION_NOTIFICATIONS_SEED,
  DEMO_MISSIONS_SEED,
} from './missionDemoData';
import {
  MissionNotification,
  MissionRecord,
  MissionServiceAdapter,
} from './missionTypes';

// Clés de stockage dédiées exclusivement aux données de démonstration locales.
// Elles ne sont jamais mélangées avec de futures réponses Supabase réelles.
const MISSIONS_STORAGE_KEY = '@sunga_local_demo_missions_v1';
const NOTIFICATIONS_STORAGE_KEY = '@sunga_local_demo_mission_notifs_v1';

export const localDemoMissionAdapter: MissionServiceAdapter = {
  mode: 'local_demo',
  isSynchronized: false,

  async loadMissions(): Promise<readonly MissionRecord[]> {
    try {
      const raw = await AsyncStorage.getItem(MISSIONS_STORAGE_KEY);
      if (!raw) {
        return [...DEMO_MISSIONS_SEED];
      }
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [...DEMO_MISSIONS_SEED];
      }
      // Garantie stricte : ne recharger que des enregistrements marqués local_demo
      const valid = parsed.filter(
        (item): item is MissionRecord =>
          Boolean(item) &&
          typeof item === 'object' &&
          (item as MissionRecord).dataSource === 'local_demo' &&
          (item as MissionRecord).isDemo === true &&
          typeof (item as MissionRecord).id === 'string',
      );
      return valid.length > 0 ? valid : [...DEMO_MISSIONS_SEED];
    } catch {
      return [...DEMO_MISSIONS_SEED];
    }
  },

  async saveMissions(missions: readonly MissionRecord[]): Promise<void> {
    const safeDemoOnly = missions.filter(
      (m) => m.isDemo === true && m.dataSource === 'local_demo',
    );
    await AsyncStorage.setItem(MISSIONS_STORAGE_KEY, JSON.stringify(safeDemoOnly));
  },

  async loadNotifications(): Promise<readonly MissionNotification[]> {
    try {
      const raw = await AsyncStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
      if (!raw) {
        return [...DEMO_MISSION_NOTIFICATIONS_SEED];
      }
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [...DEMO_MISSION_NOTIFICATIONS_SEED];
      }
      return parsed.filter(
        (n): n is MissionNotification =>
          Boolean(n) && typeof n === 'object' && (n as MissionNotification).isDemo === true,
      );
    } catch {
      return [...DEMO_MISSION_NOTIFICATIONS_SEED];
    }
  },

  async saveNotifications(notifications: readonly MissionNotification[]): Promise<void> {
    const safeDemoOnly = notifications.filter((n) => n.isDemo === true);
    await AsyncStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(safeDemoOnly));
  },

  async resetDemoData() {
    const freshMissions = [...DEMO_MISSIONS_SEED];
    const freshNotifications = [...DEMO_MISSION_NOTIFICATIONS_SEED];
    await AsyncStorage.setItem(MISSIONS_STORAGE_KEY, JSON.stringify(freshMissions));
    await AsyncStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(freshNotifications));
    return {
      missions: freshMissions,
      notifications: freshNotifications,
    };
  },
};
