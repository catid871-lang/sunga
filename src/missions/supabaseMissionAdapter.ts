import { MissionNotification, MissionOperationResult, MissionRecord, MissionServiceAdapter } from './missionTypes';

/**
 * Contrat d'architecture réservé au futur branchement Supabase (`public.missions`).
 *
 * Aucun appel réseau n'est effectué pendant la Phase 2.
 * RPC locales connues dans `supabase/migrations/20261213_security_and_rls_hardening.sql` :
 * - `accept_mission(p_mission_id uuid)`
 * - `start_mission(p_mission_id uuid)`
 * - `complete_mission(p_mission_id uuid)`
 * - `cancel_mission(p_mission_id uuid, p_reason text DEFAULT '')`
 *
 * Éléments non encore présents dans les migrations SQL locales :
 * - Tables devis (`mission_quotes`), contre-offres, litiges (`mission_disputes`)
 * - Historique d'événements (`mission_events`)
 * - Confirmation finale client distincte de la déclaration prestataire
 * - Notifications serveur en temps réel
 */
export const NOT_CONNECTED_ERROR =
  'Supabase est actuellement déconnecté : aucune opération distante sur les missions n’est exécutée.';

export const supabaseMissionAdapterPlaceholder: MissionServiceAdapter = {
  mode: 'supabase_remote',
  isSynchronized: false,

  async loadMissions(): Promise<readonly MissionRecord[]> {
    return [];
  },

  async saveMissions(): Promise<void> {
    throw new Error(NOT_CONNECTED_ERROR);
  },

  async loadNotifications(): Promise<readonly MissionNotification[]> {
    return [];
  },

  async saveNotifications(): Promise<void> {
    throw new Error(NOT_CONNECTED_ERROR);
  },
};

export function createUnavailableSupabaseOperation(): MissionOperationResult {
  return {
    success: false,
    requiresBackend: true,
    error: NOT_CONNECTED_ERROR,
  };
}
