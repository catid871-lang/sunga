import { AccountType } from '../../utils/authValidation';
import { SignedInProfileSnapshot } from '../../services/registrationService';
import { UserProfileState } from '../../data/sungaMockData';

export type AuthoritativeSpaceRole = 'visitor' | 'client' | 'provider';
export type SungaAppSpace = 'client_space' | 'provider_space';

export type RoleResolutionPhase =
  | 'unauthenticated'
  | 'resolving_role'
  | 'profile_error'
  | 'resolved';

export interface RoleGuardDecision {
  allowed: boolean;
  redirectSpace?: SungaAppSpace;
  reason?: string;
}

/**
 * Extrait le rôle autoritaire UNIQUEMENT depuis le snapshot issu de `public.profiles.account_type`.
 * Ne lit JAMAIS `localStorage` ni `user_metadata` comme autorité d'autorisation.
 */
export function resolveAuthoritativeRoleFromSnapshot(
  snapshot: SignedInProfileSnapshot | null | undefined,
): AccountType | null {
  if (!snapshot || !snapshot.found) {
    return null;
  }
  return snapshot.accountType === 'provider' ? 'provider' : 'client';
}

/**
 * Détermine le rôle actif d'exécution à partir de l'état de session authentifiée et du profil DB.
 * - Visiteur explicite non connecté -> 'visitor'
 * - Utilisateur connecté avec snapshot DB résolu -> snapshot DB (`client` | `provider`)
 * - Mode local non connecté (sans Supabase configuré) -> profile.accountType uniquement si non authentifié Supabase
 */
export function resolveEffectiveSpaceRole(params: {
  profile: UserProfileState;
  isSupabaseSessionActive: boolean;
  authoritativeDbRole: AccountType | null;
}): AuthoritativeSpaceRole | null {
  if (params.profile.isVisitor && !params.isSupabaseSessionActive) {
    return 'visitor';
  }
  if (params.isSupabaseSessionActive) {
    return params.authoritativeDbRole;
  }
  return params.profile.accountType === 'provider' ? 'provider' : 'client';
}

export function resolveTargetSpaceForRole(
  role: AuthoritativeSpaceRole,
): SungaAppSpace {
  return role === 'provider' ? 'provider_space' : 'client_space';
}

export function canAccessClientSpace(role: AuthoritativeSpaceRole | null): boolean {
  return role === 'client' || role === 'visitor';
}

export function canAccessProviderSpace(role: AuthoritativeSpaceRole | null): boolean {
  return role === 'provider';
}

/**
 * Seul un compte Client authentifié peut créer une demande de mission.
 * Les prestataires et visiteurs ne peuvent jamais déclencher `createMission`.
 */
export function canCreateClientRequest(role: AuthoritativeSpaceRole | null): boolean {
  return role === 'client';
}

/**
 * Seul un compte Prestataire authentifié peut gérer services, tarifs, zones et disponibilités.
 */
export function canManageProviderTools(role: AuthoritativeSpaceRole | null): boolean {
  return role === 'provider';
}

export function canAccessSungaOneSpace(role: AuthoritativeSpaceRole | null): boolean {
  return role === 'provider';
}

export function guardSpaceAccess(
  requestedSpace: SungaAppSpace,
  role: AuthoritativeSpaceRole | null,
): RoleGuardDecision {
  if (!role) {
    return {
      allowed: false,
      reason: 'Rôle non vérifié depuis la base de données.',
    };
  }

  const targetSpace = resolveTargetSpaceForRole(role);
  if (requestedSpace !== targetSpace) {
    return {
      allowed: false,
      redirectSpace: targetSpace,
      reason:
        requestedSpace === 'provider_space'
          ? 'Espace réservé aux comptes Prestataire.'
          : 'Espace réservé aux comptes Client.',
    };
  }

  return { allowed: true };
}
