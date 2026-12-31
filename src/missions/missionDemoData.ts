import { MissionNotification, MissionRecord } from './missionTypes';

/**
 * Aucune donnée de démonstration n'est embarquée dans l'application.
 * Toutes les missions et notifications proviennent exclusivement de Supabase.
 */
export const DEMO_CLIENT_PARTICIPANT = {
  id: '',
  fullName: '',
  initials: '',
  commune: '',
  quartier: '',
} as const;

export const DEMO_MISSIONS_SEED: readonly MissionRecord[] = [] as const;

export const DEMO_MISSION_NOTIFICATIONS_SEED: readonly MissionNotification[] = [] as const;
