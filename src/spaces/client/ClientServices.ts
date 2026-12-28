import { DemoProvider, ServiceCategoryId, UserProfileState } from '../../data/sungaMockData';
import {
  CreateMissionInput,
  MissionOperationResult,
  MissionRecord,
} from '../../missions/missionTypes';
import {
  fetchActiveProvidersResult,
  FetchProvidersResult,
} from '../../services/providerService';
import {
  fetchActivePromotionsResult,
  FetchPromotionsResult,
} from '../../services/promotionService';
import { getSupabaseClient, isSupabaseConfigured } from '../../services/supabaseClient';
import {
  AuthoritativeSpaceRole,
  canCreateClientRequest,
} from '../shared/roleAccess';

export interface ClientHomeFeedData {
  providersResult: FetchProvidersResult;
  promotionsResult: FetchPromotionsResult;
}

export interface ClientPaymentSummaryItem {
  missionId: string;
  reference: string;
  providerName: string;
  title: string;
  amount: number;
  currency: 'USD' | 'FC';
  stage: MissionRecord['stage'];
  updatedAt: string;
}

export async function fetchClientHomeFeed(): Promise<ClientHomeFeedData> {
  const [providersResult, promotionsResult] = await Promise.all([
    fetchActiveProvidersResult(),
    fetchActivePromotionsResult(),
  ]);
  return { providersResult, promotionsResult };
}

export async function searchVerifiedProvidersForClient(): Promise<FetchProvidersResult> {
  return fetchActiveProvidersResult();
}

export function guardedCreateClientMission(
  role: AuthoritativeSpaceRole | null,
  createFn: (input: CreateMissionInput) => MissionOperationResult,
  input: CreateMissionInput,
): MissionOperationResult {
  if (!canCreateClientRequest(role)) {
    return {
      success: false,
      errorCode: 'UNAUTHORIZED_ROLE',
      error:
        'Seuls les comptes Client authentifiés peuvent créer une demande de prestation.',
    };
  }
  return createFn(input);
}

/**
 * Met à jour uniquement les informations personnelles autorisées du client sur `public.profiles`.
 * Ne touche JAMAIS `account_type`.
 */
export async function updateClientPersonalProfile(params: {
  role: AuthoritativeSpaceRole | null;
  profile: UserProfileState;
}): Promise<{ success: boolean; error?: string }> {
  if (params.role !== 'client') {
    return {
      success: false,
      error: 'Modification réservée à un compte Client authentifié.',
    };
  }

  if (!isSupabaseConfigured() || !params.profile.authUserId) {
    return { success: true };
  }

  const client = getSupabaseClient();
  if (!client) {
    return { success: false, error: 'Client Supabase indisponible.' };
  }

  const phoneDigits = params.profile.phoneDigits.replace(/\D/g, '');
  const dialClean = params.profile.dialCode.trim().replace(/[^\d+]/g, '') || '+243';
  const phoneE164 = phoneDigits ? `${dialClean.startsWith('+') ? dialClean : `+${dialClean}`}${phoneDigits}` : null;

  const { error } = await client
    .from('profiles')
    .update({
      first_name: params.profile.firstName.trim(),
      last_name: params.profile.lastName.trim(),
      phone_e164: phoneE164,
      commune: params.profile.commune.trim(),
      neighborhood: params.profile.quartier.trim() || null,
      preferred_language: params.profile.preferredLanguage ?? 'fr',
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.profile.authUserId);

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true };
}

export function extractClientPaymentHistory(
  missions: readonly MissionRecord[],
): ClientPaymentSummaryItem[] {
  return missions
    .filter((m) => typeof m.agreedAmount === 'number' && m.agreedAmount > 0)
    .map((m) => ({
      missionId: m.id,
      reference: m.reference,
      providerName: m.provider.fullName || 'Prestataire SUNGA',
      title: m.title,
      amount: m.agreedAmount!,
      currency: m.agreedCurrency ?? 'FC',
      stage: m.stage,
      updatedAt: m.updatedAt,
    }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function buildClientHomeSearchShortcut(
  query: string,
  categoryId?: ServiceCategoryId,
): { query: string; categoryId: ServiceCategoryId | 'all' } {
  return {
    query,
    categoryId: categoryId ?? 'all',
  };
}

export type { DemoProvider };
