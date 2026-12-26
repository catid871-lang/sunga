import { isValidUuid } from '../chat/chatRules';
import { SupabaseChatClientLike } from '../chat/supabaseChatAdapter';
import {
  buildPublicProfileUrl,
  isValidPublicCode,
  SUNGA_PUBLIC_PROFILE_PATH_PREFIX,
  SUNGA_QR_PATH_PREFIX,
} from '../qr/qrIdentity';
import { AccountType } from '../utils/authValidation';
import {
  isPubliclyApprovedProviderMediaRow,
  PRIVATE_MEDIA_SIGNED_URL_TTL_SECONDS,
  PRIVATE_PROVIDER_MEDIA_BUCKET,
  ProviderQueryClient,
  resolvePrivateMediaUrl,
} from './providerService';

export const PUBLIC_PROFILE_MEDIA_BUCKET = PRIVATE_PROVIDER_MEDIA_BUCKET;
export const PUBLIC_PROFILE_SIGNED_URL_TTL_SECONDS = PRIVATE_MEDIA_SIGNED_URL_TTL_SECONDS; // 3600s

export interface PublicProfilePathMatch {
  code: string;
  source: 'public_link' | 'legacy_qr';
}

export interface MyPublicShareLinkResult {
  ok: boolean;
  publicCode?: string;
  profilePath?: string;
  url?: string;
  qrCodeUuid?: string | null;
  error?: string;
}

export interface PublicProfileServiceItem {
  title: string;
  categoryName: string | null;
  description: string | null;
  priceFrom: number | null;
  priceTo: number | null;
  currency: 'CDF' | 'USD';
}

export interface PublicProfileMediaItem {
  id: string;
  mediaType: 'image' | 'video';
  objectPath: string;
  caption: string | null;
}

export interface ResolvedPublicProfile {
  publicCode: string;
  accountType: AccountType;
  firstName: string;
  lastName: string;
  displayName: string;
  initials: string;
  city?: string | null;
  commune: string | null;
  neighborhood: string | null;
  bio: string | null;
  avatarPath: string | null;
  coverImagePath?: string | null;
  yearsExperience: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  currency: 'CDF' | 'USD';
  isVerified: boolean;
  isAvailable: boolean;
  providerId: string | null;
  services?: readonly PublicProfileServiceItem[];
  media?: readonly PublicProfileMediaItem[];
}

export type PublicProfileResolutionOutcome =
  | { status: 'found'; profile: ResolvedPublicProfile }
  | { status: 'invalid_code'; message: string }
  | { status: 'not_found'; message: string }
  | { status: 'unavailable'; message: string }
  | { status: 'login_required'; message: string }
  | { status: 'unconfigured'; message: string }
  | { status: 'error'; message: string };

const RETURN_URL_SESSION_KEY = 'sunga_pending_public_profile_return';

const inFlightResolutions = new Map<string, Promise<PublicProfileResolutionOutcome>>();

export function parsePublicProfilePath(pathname: string): PublicProfilePathMatch | null {
  const clean = pathname.replace(/\/+$/, '');
  if (clean.startsWith(SUNGA_PUBLIC_PROFILE_PATH_PREFIX)) {
    const code = decodeURIComponent(clean.slice(SUNGA_PUBLIC_PROFILE_PATH_PREFIX.length)).trim();
    if (!code || code.includes('/')) return null;
    return { code, source: 'public_link' };
  }
  if (clean.startsWith(SUNGA_QR_PATH_PREFIX)) {
    const code = decodeURIComponent(clean.slice(SUNGA_QR_PATH_PREFIX.length)).trim();
    if (!code || code.includes('/')) return null;
    return { code, source: 'legacy_qr' };
  }
  return null;
}

export function savePendingPublicProfileReturn(pathname: string): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      if (parsePublicProfilePath(pathname)) {
        window.sessionStorage.setItem(RETURN_URL_SESSION_KEY, pathname);
      }
    }
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}

export function consumePendingPublicProfileReturn(): string | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const value = window.sessionStorage.getItem(RETURN_URL_SESSION_KEY);
      if (value) {
        window.sessionStorage.removeItem(RETURN_URL_SESSION_KEY);
        return parsePublicProfilePath(value) ? value : null;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

function isRpcMissing(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code ?? '').toUpperCase();
  const msg = String(err.message ?? '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    msg.includes('could not find the function') ||
    msg.includes('does not exist')
  );
}

function makeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.charAt(0) ?? '';
  const second = parts[1]?.charAt(0) ?? '';
  return `${first}${second}`.toUpperCase() || 'SG';
}

function parseOptionalNumber(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    const num = Number(raw.trim());
    if (Number.isFinite(num)) return num;
  }
  return null;
}

function parsePublicServices(raw: unknown): PublicProfileServiceItem[] {
  if (!Array.isArray(raw)) return [];
  const items: PublicProfileServiceItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    if (row.is_active === false) continue;
    const title = String(row.title ?? row.name ?? '').trim();
    if (!title) continue;
    items.push({
      title,
      categoryName: row.category_name ? String(row.category_name).trim() : null,
      description: row.description ? String(row.description).trim() : null,
      priceFrom: parseOptionalNumber(row.price_from),
      priceTo: parseOptionalNumber(row.price_to),
      currency: String(row.currency ?? '').toUpperCase() === 'USD' ? 'USD' : 'CDF',
    });
  }
  return items;
}

function parsePublicMedia(raw: unknown): PublicProfileMediaItem[] {
  if (!Array.isArray(raw)) return [];
  const items: PublicProfileMediaItem[] = [];
  raw.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') return;
    const row = entry as Record<string, unknown>;
    // Ne jamais traiter un média masqué, rejeté ou non approuvé comme publiable
    if (!isPubliclyApprovedProviderMediaRow(row)) return;
    const objectPath = String(row.object_path ?? row.path ?? '').trim();
    if (!objectPath) return;
    // Défense en profondeur : ne jamais exposer de pièce justificative de vérification
    if (
      objectPath.includes('s1-verification-docs') ||
      objectPath.includes('sunga-verification-private')
    ) {
      return;
    }
    const rawType = String(row.media_type ?? row.type ?? 'image').toLowerCase();
    const mediaType: 'image' | 'video' = rawType.includes('video') ? 'video' : 'image';
    items.push({
      id: String(row.id ?? `media-${index}`),
      mediaType,
      objectPath,
      caption: row.caption ? String(row.caption).trim() : null,
    });
  });
  return items;
}

/**
 * Normalise un `profile_path` renvoyé par le backend (doit commencer par `/u/`
 * et contenir un code public valide). Ne fabrique jamais d'ID côté client.
 */
function sanitizeProfilePath(rawPath: unknown, fallbackPublicCode: string): string {
  if (typeof rawPath === 'string') {
    const trimmed = rawPath.trim();
    if (trimmed.startsWith(SUNGA_PUBLIC_PROFILE_PATH_PREFIX)) {
      const match = parsePublicProfilePath(trimmed);
      if (match?.code && isValidPublicCode(match.code)) {
        return `${SUNGA_PUBLIC_PROFILE_PATH_PREFIX}${match.code}`;
      }
    }
  }
  return `${SUNGA_PUBLIC_PROFILE_PATH_PREFIX}${fallbackPublicCode}`;
}

/**
 * Signe un chemin de média privé (`sunga-provider-media`) avec un TTL de 3600 s.
 * Ne transforme jamais un chemin Storage en URL publique permanente.
 */
export async function signPublicProfileMediaPath(
  client: ProviderQueryClient | null | undefined,
  objectPath: string | null | undefined,
): Promise<{
  url: string | null;
  isUnavailable: boolean;
  expiresAtMs: number | null;
  reason?: string;
}> {
  const trimmed = (objectPath ?? '').trim();
  if (!trimmed) {
    return {
      url: null,
      isUnavailable: true,
      expiresAtMs: null,
      reason: 'empty_path',
    };
  }
  if (
    trimmed.includes('s1-verification-docs') ||
    trimmed.includes('sunga-verification-private')
  ) {
    return {
      url: null,
      isUnavailable: true,
      expiresAtMs: null,
      reason: 'verification_doc_forbidden',
    };
  }
  const resolved = await resolvePrivateMediaUrl(client, trimmed);
  if (resolved.isUnavailable || !resolved.url) {
    return {
      url: null,
      isUnavailable: true,
      expiresAtMs: null,
      reason: resolved.reason,
    };
  }
  return {
    url: resolved.url,
    isUnavailable: false,
    expiresAtMs: Date.now() + PUBLIC_PROFILE_SIGNED_URL_TTL_SECONDS * 1000,
  };
}

export function isSignedMediaUrlExpired(
  expiresAtMs: number | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!expiresAtMs || !Number.isFinite(expiresAtMs)) return false;
  return nowMs >= expiresAtMs;
}

/**
 * Récupère le code public unifié via `get_my_public_share_identity()`
 * (accepte `profile_path` si fourni par le serveur, sinon dérive `/u/${public_code}`,
 * avec repli sur `get_my_qr_code` sans jamais générer d'identifiant côté client).
 */
export async function fetchMyPublicShareLinkWithClient(params: {
  client: SupabaseChatClientLike | null;
  currentUserId?: string | null;
  isVisitor?: boolean;
}): Promise<MyPublicShareLinkResult> {
  if (params.isVisitor || !params.currentUserId || !isValidUuid(params.currentUserId)) {
    return {
      ok: false,
      error: 'Connectez-vous pour obtenir votre lien de profil public SUNGA.',
    };
  }
  if (!params.client) {
    return {
      ok: false,
      error: 'Connexion Supabase non configurée.',
    };
  }

  try {
    const shareRes = await params.client.rpc('get_my_public_share_identity');
    if (!shareRes.error && shareRes.data) {
      const row = (Array.isArray(shareRes.data) ? shareRes.data[0] : shareRes.data) as Record<
        string,
        unknown
      >;
      const publicCode = typeof row?.public_code === 'string' ? row.public_code.trim() : '';
      const qrCodeUuid =
        typeof row?.qr_code === 'string' && isValidUuid(row.qr_code.trim())
          ? row.qr_code.trim().toLowerCase()
          : null;
      if (isValidPublicCode(publicCode)) {
        const profilePath = sanitizeProfilePath(row?.profile_path, publicCode);
        const canonicalCode =
          parsePublicProfilePath(profilePath)?.code ?? publicCode;
        return {
          ok: true,
          publicCode: canonicalCode,
          profilePath,
          qrCodeUuid,
          url: buildPublicProfileUrl(canonicalCode),
        };
      }
    }

    // Repli vers la RPC QR existante (code UUID distinct de auth.uid())
    const qrRes = await params.client.rpc('get_my_qr_code');
    if (qrRes.error) {
      return {
        ok: false,
        error: isRpcMissing(qrRes.error)
          ? 'Service de lien public indisponible sur le serveur Supabase.'
          : qrRes.error.message || 'Impossible de récupérer votre lien public.',
      };
    }
    const raw = Array.isArray(qrRes.data) ? qrRes.data[0] : qrRes.data;
    const candidate =
      typeof raw === 'string'
        ? raw.trim().toLowerCase()
        : raw && typeof raw === 'object'
          ? String(
              (raw as Record<string, unknown>).get_my_qr_code ??
                (raw as Record<string, unknown>).qr_code ??
                '',
            )
              .trim()
              .toLowerCase()
          : '';
    if (!isValidUuid(candidate)) {
      return { ok: false, error: 'Code public SUNGA indisponible.' };
    }
    return {
      ok: true,
      publicCode: candidate,
      profilePath: `${SUNGA_PUBLIC_PROFILE_PATH_PREFIX}${candidate}`,
      qrCodeUuid: candidate,
      url: buildPublicProfileUrl(candidate),
    };
  } catch {
    return { ok: false, error: 'Erreur réseau lors du chargement de votre lien public.' };
  }
}

/**
 * Résout un profil public via `/u/:publicCode` exclusivement via la RPC
 * `resolve_public_profile(p_public_code)` (avec repli compatible QR si la RPC
 * n'est pas encore déployée et qu'un UUID QR valide est fourni).
 * N'interroge jamais `public.profiles` directement et n'expose jamais d'UUID,
 * e-mail, téléphone privé ni document de vérification.
 */
export async function resolvePublicProfileByCodeWithClient(params: {
  client: SupabaseChatClientLike | null;
  code: string;
  isAuthenticated: boolean;
  skipDedup?: boolean;
}): Promise<PublicProfileResolutionOutcome> {
  const cleanCode = params.code.trim();
  if (!cleanCode || (!isValidPublicCode(cleanCode) && !isValidUuid(cleanCode))) {
    return {
      status: 'invalid_code',
      message: 'Ce lien de profil SUNGA est invalide ou incomplet.',
    };
  }

  if (!params.client) {
    return {
      status: 'unconfigured',
      message: 'Service indisponible pour charger ce profil pour le moment.',
    };
  }

  const dedupKey = `${cleanCode.toLowerCase()}::${params.isAuthenticated ? '1' : '0'}`;
  if (!params.skipDedup && inFlightResolutions.has(dedupKey)) {
    return inFlightResolutions.get(dedupKey)!;
  }

  const exec = (async (): Promise<PublicProfileResolutionOutcome> => {
    try {
      const rpcRes = await params.client!.rpc('resolve_public_profile', {
        p_public_code: cleanCode,
      });

      if (!rpcRes.error) {
        const row = (Array.isArray(rpcRes.data) ? rpcRes.data[0] : rpcRes.data) as Record<
          string,
          unknown
        > | null;
        if (!row) {
          return {
            status: 'unavailable',
            message: 'Ce profil SUNGA est introuvable ou temporairement indisponible.',
          };
        }
        if (row.is_available === false) {
          return {
            status: 'unavailable',
            message: 'Ce profil SUNGA est temporairement indisponible.',
          };
        }
        const accountType: AccountType = row.account_type === 'provider' ? 'provider' : 'client';
        const firstName = String(row.first_name ?? '').trim();
        const lastName = String(row.last_name ?? '').trim();
        const displayName =
          String(row.display_name ?? '').trim() ||
          [firstName, lastName].filter(Boolean).join(' ') ||
          (accountType === 'provider' ? 'Prestataire SUNGA' : 'Client SUNGA');
        const services = parsePublicServices(row.services);
        const media = parsePublicMedia(row.media);
        return {
          status: 'found',
          profile: {
            publicCode: String(row.public_code ?? cleanCode).trim(),
            accountType,
            firstName,
            lastName,
            displayName,
            initials: makeInitials(displayName),
            city: row.city ? String(row.city).trim() : null,
            commune: row.commune ? String(row.commune).trim() : null,
            neighborhood: row.neighborhood ? String(row.neighborhood).trim() : null,
            bio: row.bio ? String(row.bio).trim() : null,
            avatarPath: row.avatar_path ? String(row.avatar_path).trim() : null,
            coverImagePath: row.cover_image_path
              ? String(row.cover_image_path).trim()
              : null,
            yearsExperience:
              typeof row.years_experience === 'number' && Number.isFinite(row.years_experience)
                ? Math.floor(row.years_experience)
                : null,
            minPrice: parseOptionalNumber(row.min_price),
            maxPrice: parseOptionalNumber(row.max_price),
            currency: row.currency === 'USD' ? 'USD' : 'CDF',
            isVerified: accountType === 'provider' && row.is_verified === true,
            isAvailable: row.is_available !== false,
            // `resolve_public_profile` n'expose jamais `provider_id` ni d'UUID interne.
            providerId: null,
            services,
            media,
          },
        };
      }

      // Repli compatible QR si la nouvelle RPC n'est pas encore déployée
      if (isRpcMissing(rpcRes.error) && isValidUuid(cleanCode)) {
        if (!params.isAuthenticated) {
          return {
            status: 'login_required',
            message: 'Connectez-vous à SUNGA pour ouvrir ce profil partagé.',
          };
        }
        const qrRes = await params.client!.rpc('resolve_user_qr_code', {
          p_qr_code: cleanCode.toLowerCase(),
        });
        if (qrRes.error) {
          return {
            status: 'unavailable',
            message: 'Ce profil SUNGA est introuvable ou indisponible.',
          };
        }
        const row = (Array.isArray(qrRes.data) ? qrRes.data[0] : qrRes.data) as Record<
          string,
          unknown
        > | null;
        if (!row || !row.user_id || row.is_blocked === true) {
          return {
            status: 'unavailable',
            message: 'Ce profil SUNGA est introuvable ou temporairement indisponible.',
          };
        }
        const accountType: AccountType = row.account_type === 'provider' ? 'provider' : 'client';
        const firstName = String(row.first_name ?? '').trim();
        const lastName = String(row.last_name ?? '').trim();
        const displayName =
          [firstName, lastName].filter(Boolean).join(' ') || 'Utilisateur SUNGA';
        const uid = String(row.user_id).trim();
        return {
          status: 'found',
          profile: {
            publicCode: cleanCode.toLowerCase(),
            accountType,
            firstName,
            lastName,
            displayName,
            initials: makeInitials(displayName),
            city: null,
            commune: null,
            neighborhood: null,
            bio: null,
            avatarPath: null,
            coverImagePath: null,
            yearsExperience: null,
            minPrice: null,
            maxPrice: null,
            currency: 'CDF',
            isVerified: false,
            isAvailable: true,
            providerId: accountType === 'provider' && isValidUuid(uid) ? uid : null,
            services: [],
            media: [],
          },
        };
      }

      return {
        status: 'error',
        message: 'Impossible de charger ce profil public pour le moment.',
      };
    } catch {
      return {
        status: 'error',
        message: 'Erreur réseau lors du chargement de ce profil public.',
      };
    }
  })();

  if (!params.skipDedup) {
    inFlightResolutions.set(dedupKey, exec);
    void exec.finally(() => {
      inFlightResolutions.delete(dedupKey);
    });
  }

  return exec;
}

export async function shareOrCopyProfileLink(params: {
  url: string;
  displayName: string;
  preferCopyOnly?: boolean;
}): Promise<{ ok: boolean; method: 'share' | 'clipboard' | 'none'; message: string }> {
  const shareText = `Découvrez le profil SUNGA de ${params.displayName}`;

  if (
    !params.preferCopyOnly &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function'
  ) {
    try {
      await navigator.share({
        title: `${params.displayName} — SUNGA`,
        text: shareText,
        url: params.url,
      });
      return { ok: true, method: 'share', message: 'Lien partagé.' };
    } catch (err) {
      if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
        return { ok: false, method: 'none', message: '' };
      }
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(params.url);
      return { ok: true, method: 'clipboard', message: 'Lien copié.' };
    } catch {
      // Fallback below
    }
  }

  return {
    ok: false,
    method: 'none',
    message: 'Copie automatique indisponible sur cet appareil.',
  };
}
