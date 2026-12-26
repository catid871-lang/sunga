import QRCode from 'qrcode';
import { isValidUuid } from '../chat/chatRules';

export const SUNGA_QR_CANONICAL_ORIGIN = 'https://sunga-red.vercel.app';
export const SUNGA_QR_ALLOWED_ORIGINS: ReadonlySet<string> = new Set([
  'https://sunga-red.vercel.app',
  'https://sunga.app',
  'https://www.sunga.app',
]);
export const SUNGA_PUBLIC_PROFILE_PATH_PREFIX = '/u/';
export const SUNGA_PUBLIC_PROFILE_DEEP_LINK_PREFIX = 'sunga://u/';
export const SUNGA_QR_DEEP_LINK_PREFIX = 'sunga://q/';
export const SUNGA_QR_PATH_PREFIX = '/q/';

const QR_MAX_PAYLOAD_LENGTH = 512;
const PUBLIC_CODE_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;

export function isValidPublicCode(candidate: string): boolean {
  return PUBLIC_CODE_REGEX.test(candidate.trim());
}

export function buildPublicProfileUrl(publicCode: string): string {
  return `${SUNGA_QR_CANONICAL_ORIGIN}${SUNGA_PUBLIC_PROFILE_PATH_PREFIX}${encodeURIComponent(publicCode.trim())}`;
}

export type QrValidationErrorCode =
  | 'EMPTY_PAYLOAD'
  | 'PAYLOAD_TOO_LONG'
  | 'UNTRUSTED_ORIGIN'
  | 'INVALID_FORMAT';

export interface SungaQrPayloadParseResult {
  valid: boolean;
  qrCodeUuid?: string;
  publicCode?: string;
  canonicalUrl?: string;
  errorCode?: QrValidationErrorCode;
  error?: string;
}

export interface PersonalQrIdentityResult {
  ok: boolean;
  reason?:
    | 'visitor'
    | 'unauthenticated'
    | 'not_configured'
    | 'permission_denied'
    | 'rpc_unavailable'
    | 'invalid_qr_uuid'
    | 'error';
  qrCodeUuid?: string;
  publicCode?: string;
  maskedTokenPreview?: string;
  payloadUrl?: string;
  error?: string;
}

export interface QrMatrixRenderData {
  size: number;
  quietZoneModules: number;
  totalModules: number;
  pathData: string;
}

/**
 * Construit les métadonnées d'affichage QR à partir de l'identifiant QR retourné par
 * la RPC Supabase `public.get_my_qr_code()` (distinct de `auth.uid()`).
 * Unifie le QR sur le lien public canonique `/u/CODE_PUBLIC`.
 * Aucune donnée sensible, aucun e-mail, aucun téléphone ni jeton de session.
 */
export function buildPersonalQrFromUuid(
  qrCodeUuid: string,
  publicCode?: string | null,
): PersonalQrIdentityResult {
  const normalized = qrCodeUuid.trim().toLowerCase();
  if (!isValidUuid(normalized)) {
    return {
      ok: false,
      reason: 'invalid_qr_uuid',
      error: 'Référence QR reçue depuis Supabase invalide.',
    };
  }

  const cleanPublicCode =
    publicCode && isValidPublicCode(publicCode) ? publicCode.trim() : normalized;

  return {
    ok: true,
    qrCodeUuid: normalized,
    publicCode: cleanPublicCode,
    maskedTokenPreview: `${cleanPublicCode.slice(0, 6).toUpperCase()}••••${cleanPublicCode.slice(-4).toUpperCase()}`,
    payloadUrl: buildPublicProfileUrl(cleanPublicCode),
  };
}

function validateExtractedCode(candidate: string): SungaQrPayloadParseResult {
  const trimmed = candidate.trim();
  const lower = trimmed.toLowerCase();
  if (isValidUuid(lower)) {
    return {
      valid: true,
      qrCodeUuid: lower,
      publicCode: lower,
      canonicalUrl: buildPublicProfileUrl(lower),
    };
  }
  if (isValidPublicCode(trimmed)) {
    return {
      valid: true,
      publicCode: trimmed,
      canonicalUrl: buildPublicProfileUrl(trimmed),
    };
  }
  return {
    valid: false,
    errorCode: 'INVALID_FORMAT',
    error: 'Ce QR code ne contient pas une référence SUNGA valide.',
  };
}

function validateExtractedUuid(candidate: string): SungaQrPayloadParseResult {
  const normalized = candidate.trim().toLowerCase();
  if (!isValidUuid(normalized)) {
    return {
      valid: false,
      errorCode: 'INVALID_FORMAT',
      error: 'Ce QR code ne contient pas une référence SUNGA valide.',
    };
  }

  return {
    valid: true,
    qrCodeUuid: normalized,
    publicCode: normalized,
    canonicalUrl: buildPublicProfileUrl(normalized),
  };
}

/**
 * Valide strictement le format et l'origine du QR code scanné avant d'appeler
 * la RPC Supabase `resolve_user_qr_code({ p_qr_code })` ou `resolve_public_profile({ p_public_code })`.
 *
 * Formats acceptés :
 * - URL HTTPS SUNGA canonique : https://sunga-red.vercel.app/u/<CODE_PUBLIC>
 * - Deep link officiel : sunga://u/<CODE_PUBLIC>
 * - Rétrocompatibilité QR : https://sunga-red.vercel.app/q/<uuid> et sunga://q/<uuid>
 * - UUID brut du QR code retourné par `get_my_qr_code()` : <uuid>
 */
export function parseSungaQrPayload(rawText: string): SungaQrPayloadParseResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      valid: false,
      errorCode: 'EMPTY_PAYLOAD',
      error: 'QR code vide ou illisible.',
    };
  }

  if (trimmed.length > QR_MAX_PAYLOAD_LENGTH) {
    return {
      valid: false,
      errorCode: 'PAYLOAD_TOO_LONG',
      error: 'Ce QR code dépasse la taille maximale autorisée par SUNGA.',
    };
  }

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return {
      valid: false,
      errorCode: 'UNTRUSTED_ORIGIN',
      error: 'Origine du QR code refusée pour des raisons de sécurité.',
    };
  }

  // UUID brut directement encodé
  if (isValidUuid(trimmed)) {
    return validateExtractedUuid(trimmed);
  }

  // Deep link officiel : sunga://u/<CODE_PUBLIC>
  if (lower.startsWith(SUNGA_PUBLIC_PROFILE_DEEP_LINK_PREFIX)) {
    const codePart = trimmed.slice(SUNGA_PUBLIC_PROFILE_DEEP_LINK_PREFIX.length);
    if (!codePart || codePart.includes('/') || codePart.includes('?') || codePart.includes('#')) {
      return {
        valid: false,
        errorCode: 'INVALID_FORMAT',
        error: 'Lien de profil public SUNGA invalide.',
      };
    }
    return validateExtractedCode(codePart);
  }

  // Deep link officiel rétrocompatible : sunga://q/<uuid>
  if (lower.startsWith(SUNGA_QR_DEEP_LINK_PREFIX)) {
    const uuidPart = trimmed.slice(SUNGA_QR_DEEP_LINK_PREFIX.length);
    if (!uuidPart || uuidPart.includes('/') || uuidPart.includes('?') || uuidPart.includes('#')) {
      return {
        valid: false,
        errorCode: 'INVALID_FORMAT',
        error: 'Lien QR SUNGA invalide.',
      };
    }
    return validateExtractedUuid(uuidPart);
  }

  // URL HTTPS officielle : /u/<CODE_PUBLIC> ou /q/<uuid>
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    return {
      valid: false,
      errorCode: 'INVALID_FORMAT',
      error: 'Ce QR code n’est pas un QR code SUNGA valide.',
    };
  }

  if (parsedUrl.protocol !== 'https:' || !SUNGA_QR_ALLOWED_ORIGINS.has(parsedUrl.origin)) {
    return {
      valid: false,
      errorCode: 'UNTRUSTED_ORIGIN',
      error: 'Ce QR code ne provient pas d’une origine SUNGA autorisée.',
    };
  }

  if (parsedUrl.search || parsedUrl.hash) {
    return {
      valid: false,
      errorCode: 'INVALID_FORMAT',
      error: 'Paramètres non autorisés détectés dans le QR code.',
    };
  }

  if (parsedUrl.pathname.startsWith(SUNGA_PUBLIC_PROFILE_PATH_PREFIX)) {
    const codePart = parsedUrl.pathname.slice(SUNGA_PUBLIC_PROFILE_PATH_PREFIX.length);
    if (!codePart || codePart.includes('/')) {
      return {
        valid: false,
        errorCode: 'INVALID_FORMAT',
        error: 'Code de profil public SUNGA manquant ou mal formé.',
      };
    }
    return validateExtractedCode(codePart);
  }

  if (parsedUrl.pathname.startsWith(SUNGA_QR_PATH_PREFIX)) {
    const uuidPart = parsedUrl.pathname.slice(SUNGA_QR_PATH_PREFIX.length);
    if (!uuidPart || uuidPart.includes('/')) {
      return {
        valid: false,
        errorCode: 'INVALID_FORMAT',
        error: 'Référence QR SUNGA manquante ou mal formée.',
      };
    }
    return validateExtractedUuid(uuidPart);
  }

  return {
    valid: false,
    errorCode: 'INVALID_FORMAT',
    error: 'Chemin de profil QR SUNGA invalide.',
  };
}

/**
 * Génère la matrice réelle d'un QR code via la bibliothèque `qrcode`
 * et produit un tracé SVG vectoriel déterministe (sans innerHTML).
 */
export function buildQrMatrixRenderData(
  payloadUrl: string,
  quietZoneModules = 2,
): QrMatrixRenderData {
  const qr = QRCode.create(payloadUrl, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const commands: string[] = [];

  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (qr.modules.get(row, col)) {
        commands.push(`M${col + quietZoneModules} ${row + quietZoneModules}h1v1h-1z`);
      }
    }
  }

  return {
    size,
    quietZoneModules,
    totalModules: size + quietZoneModules * 2,
    pathData: commands.join(''),
  };
}

/**
 * Génère une image PNG haute résolution (Data URI) réelle via `qrcode`
 * pour le téléchargement et le partage natif.
 */
export async function generateQrPngDataUrl(
  payloadUrl: string,
  width = 800,
): Promise<string> {
  return QRCode.toDataURL(payloadUrl, {
    type: 'image/png',
    width,
    margin: 3,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#151515',
      light: '#FFFFFF',
    },
  });
}
