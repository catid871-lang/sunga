import { AuthoritativeSpaceRole, canAccessClientSpace } from '../shared/roleAccess';

export type ClientRouteId = 'home' | 'search' | 'chat' | 'profile' | 'settings';

export const CLIENT_ROUTES: readonly ClientRouteId[] = [
  'home',
  'search',
  'chat',
  'profile',
  'settings',
];

export type ClientSubRouteId =
  | 'missions'
  | 'payments'
  | 'history'
  | 'reviews'
  | 'favorites'
  | 'qr_code'
  | 'qr_scanner'
  | 'personal_info';

const FORBIDDEN_CLIENT_ROUTES = new Set<string>([
  'dashboard',
  'services',
  'pricing',
  'areas',
  'availability',
  'verification',
  'sunga_one',
  'earnings',
  'pro_profile',
  'activity',
]);

export function isClientRoute(route: string): route is ClientRouteId {
  return (CLIENT_ROUTES as readonly string[]).includes(route);
}

/**
 * Garde de route stricte pour l'espace SUNGA CLIENT.
 * Rejette toute route Prestataire et redirige vers `'home'`.
 */
export function resolveClientRoute(
  requestedRoute: string,
  role: AuthoritativeSpaceRole | null,
): { route: ClientRouteId; redirected: boolean } {
  if (!canAccessClientSpace(role)) {
    return { route: 'home', redirected: true };
  }
  if (FORBIDDEN_CLIENT_ROUTES.has(requestedRoute) || !isClientRoute(requestedRoute)) {
    return { route: 'home', redirected: true };
  }
  return { route: requestedRoute, redirected: false };
}
