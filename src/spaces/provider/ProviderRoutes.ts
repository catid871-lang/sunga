import { AuthoritativeSpaceRole, canAccessProviderSpace } from '../shared/roleAccess';

export type ProviderRouteId =
  | 'dashboard'
  | 'notifications'
  | 'services'
  | 'missions'
  | 'chat'
  | 'profile'
  | 'settings'
  | 'cayo_ai';

export type ProviderWorkspaceTab =
  | 'services'
  | 'pricing'
  | 'areas'
  | 'availability'
  | 'earnings';

export const PROVIDER_ROUTES: readonly ProviderRouteId[] = [
  'dashboard',
  'notifications',
  'services',
  'missions',
  'chat',
  'profile',
  'settings',
  'cayo_ai',
];

const FORBIDDEN_PROVIDER_ROUTES = new Set<string>([
  'home',
  'search',
  'favorites',
  'client_reviews',
  'create_request',
  'payments_client',
]);

export function isProviderRoute(route: string): route is ProviderRouteId {
  return (PROVIDER_ROUTES as readonly string[]).includes(route);
}

/**
 * Garde de route stricte pour l'espace SUNGA PRESTATAIRE.
 * Rejette toute route Client (ex: Accueil Client `home`, Recherche `search`, création de demande)
 * et redirige vers `'dashboard'`.
 */
export function resolveProviderRoute(
  requestedRoute: string,
  role: AuthoritativeSpaceRole | null,
): { route: ProviderRouteId; redirected: boolean } {
  if (!canAccessProviderSpace(role)) {
    return { route: 'dashboard', redirected: true };
  }
  if (FORBIDDEN_PROVIDER_ROUTES.has(requestedRoute) || !isProviderRoute(requestedRoute)) {
    return { route: 'dashboard', redirected: true };
  }
  return { route: requestedRoute, redirected: false };
}
